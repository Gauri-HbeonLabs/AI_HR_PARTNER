// Branded, print-ready PDF payslip generator.
// Uses jsPDF + jspdf-autotable. Pure browser-side.

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { Payslip, PayGroup, EmployeeExtra } from "./payrollStore";
import { inr } from "./payrollStore";

export type PayslipPdfContext = {
  slip: Payslip;
  group?: PayGroup;
  extra?: EmployeeExtra;
  employee?: { id: string; n: string; dept?: string; role?: string; doj?: string; email?: string; loc?: string };
  company?: {
    name: string;
    address: string;
    cin?: string;
    pan?: string;
    tan?: string;
  };
};

const DEFAULT_COMPANY = {
  name: "OnCloud HCM Pvt. Ltd.",
  address: "Tower B, Embassy TechVillage, Outer Ring Road, Bengaluru 560103, IN",
  cin: "U72900KA2018PTC123456",
  pan: "AABCO1234F",
  tan: "BLRO12345E",
};

// Brand colors (sRGB) — tuned to match the app's --primary / --accent / --ai tokens.
const BRAND = {
  primary: [42, 32, 86] as [number, number, number],   // deep navy
  accent: [38, 154, 188] as [number, number, number],  // electric cyan
  ai: [129, 76, 213] as [number, number, number],      // violet
  ink: [28, 30, 48] as [number, number, number],
  muted: [110, 116, 138] as [number, number, number],
  hairline: [220, 224, 232] as [number, number, number],
  surface: [246, 247, 251] as [number, number, number],
  success: [60, 145, 90] as [number, number, number],
};

function fyForCycle(cycle: string): string {
  const [y, m] = cycle.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  const endShort = String((start + 1) % 100).padStart(2, "0");
  return `${start}-${endShort}`;
}

function monthLabel(cycle: string): string {
  const [y, m] = cycle.split("-").map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleString("en-IN", { month: "long", year: "numeric" });
}

export function buildPayslipPdf(ctx: PayslipPdfContext, existing?: jsPDF): jsPDF {
  const { slip, group, extra, employee } = ctx;
  const company = { ...DEFAULT_COMPANY, ...ctx.company };

  const doc = existing ?? new jsPDF({ unit: "pt", format: "a4", compress: true });
  if (existing) existing.addPage();
  // jsPDF's built-in Helvetica has no glyph for ₹ (U+20B9) — it renders as a
  // superscript "1" and corrupts the trailing characters. Use ASCII "Rs." for
  // the PDF only; on-screen UI keeps using inr() with the ₹ symbol.
  const rs = (n: number) => `Rs. ${inr(n).replace("₹", "").trim()}`;
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const margin = 36;

  // ── Branded header strip ────────────────────────────────────────────────
  doc.setFillColor(...BRAND.primary);
  doc.rect(0, 0, W, 96, "F");
  // accent ribbon
  doc.setFillColor(...BRAND.accent);
  doc.rect(0, 96, W, 4, "F");

  // Logo mark — geometric circle + arc to look brand-y without external assets.
  doc.setFillColor(255, 255, 255);
  doc.circle(margin + 18, 48, 18, "F");
  doc.setFillColor(...BRAND.ai);
  doc.circle(margin + 18, 48, 12, "F");
  doc.setFillColor(...BRAND.accent);
  doc.circle(margin + 24, 44, 5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(company.name, margin + 48, 44);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(company.address, margin + 48, 58);
  doc.text(`CIN: ${company.cin}   PAN: ${company.pan}   TAN: ${company.tan}`, margin + 48, 70);

  // Right side: payslip title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("PAYSLIP", W - margin, 44, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`for ${monthLabel(slip.cycle)}`, W - margin, 60, { align: "right" });
  doc.text(`FY ${fyForCycle(slip.cycle)}`, W - margin, 74, { align: "right" });

  let y = 124;

  // ── Employee details card ───────────────────────────────────────────────
  // Row geometry — guarantee label + value never collide. Label sits at `ry`,
  // value at `ry + valueOffset`, next row at `ry + rowH`.
  const cardPad = 14;
  const labelSize = 7.5;
  const valueSize = 9;
  const valueOffset = 11;          // px below label baseline
  const rowH = 22;                  // gap to next label baseline
  const cardH = cardPad + rows_count() * rowH + 6;

  function rows_count() { return 5; }

  doc.setDrawColor(...BRAND.hairline);
  doc.setFillColor(...BRAND.surface);
  doc.roundedRect(margin, y, W - margin * 2, cardH, 6, 6, "FD");

  const colL = margin + 14;
  const colR = W / 2 + 6;
  // Available width per column for value text (leave 14pt gutter on right).
  const colValueMaxW = (W / 2) - margin - 20;

  // Shrink-to-fit helper: if a string at `size` is wider than `maxW`, drop the
  // font size step-by-step until it fits (down to a sane floor).
  function drawFit(text: string, x: number, ty: number, maxW: number, size: number, opts?: { align?: "left" | "right" }) {
    let s = size;
    doc.setFontSize(s);
    while (s > 6 && doc.getTextWidth(text) > maxW) {
      s -= 0.5;
      doc.setFontSize(s);
    }
    doc.text(text, x, ty, opts);
  }

  const rows: [string, string, string, string][] = [
    ["Employee", slip.empName, "Employee ID", slip.empId],
    ["Department", employee?.dept ?? "—", "Designation", employee?.role ?? "—"],
    ["Date of joining", employee?.doj ?? "—", "Location", employee?.loc ?? "—"],
    ["PAN", extra?.pan ?? "—", "Bank A/C", extra?.bankAccount ? `${extra.bankName ?? ""} · ${extra.bankAccount}` : "—"],
    ["UAN / PF", extra?.aadhaar ?? "—", "Pay group", group?.name ?? slip.payGroupId],
  ];

  let ry = y + cardPad;
  rows.forEach(([la, va, lb, vb]) => {
    doc.setTextColor(...BRAND.muted);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(labelSize);
    doc.text(la.toUpperCase(), colL, ry);
    doc.text(lb.toUpperCase(), colR, ry);
    doc.setTextColor(...BRAND.ink);
    doc.setFont("helvetica", "bold");
    drawFit(String(va), colL, ry + valueOffset, colValueMaxW, valueSize);
    drawFit(String(vb), colR, ry + valueOffset, colValueMaxW, valueSize);
    doc.setFont("helvetica", "normal");
    ry += rowH;
  });

  y += cardH + 14;

  // ── Working days strip ──────────────────────────────────────────────────
  doc.setDrawColor(...BRAND.hairline);
  doc.line(margin, y, W - margin, y);
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.muted);
  const stripCells = [
    ["Working days", String(slip.workingDays)],
    ["Paid days", String(slip.paidDays)],
    ["LOP days", String(Math.max(0, slip.workingDays - slip.paidDays))],
    ["Tax regime", (extra?.taxRegime ?? "new").toUpperCase()],
  ];
  const cellW = (W - margin * 2) / stripCells.length;
  stripCells.forEach(([k, v], i) => {
    const x = margin + i * cellW;
    doc.setTextColor(...BRAND.muted);
    doc.setFontSize(7.5);
    doc.text(k.toUpperCase(), x + 4, y + 14);
    doc.setTextColor(...BRAND.ink);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(v, x + 4, y + 30);
    doc.setFont("helvetica", "normal");
  });
  y += 38;
  doc.setDrawColor(...BRAND.hairline);
  doc.line(margin, y, W - margin, y);
  y += 12;

  // ── Earnings / Deductions side-by-side tables ───────────────────────────
  const earnings = slip.lines.filter((l) => l.kind === "earning");
  const deductions = slip.lines.filter((l) => l.kind === "deduction");
  const tableWidth = (W - margin * 2 - 12) / 2;

  autoTable(doc, {
    startY: y,
    margin: { left: margin },
    tableWidth,
    head: [["Earnings", "Amount (INR)"]],
    body: [
      ...earnings.map((l) => [l.name, inr(l.amount).replace("₹", "")]),
      [{ content: "Gross earnings", styles: { fontStyle: "bold" } }, { content: inr(slip.gross).replace("₹", ""), styles: { fontStyle: "bold", halign: "right" } }],
    ],
    styles: { font: "helvetica", fontSize: 9, cellPadding: 5, lineColor: BRAND.hairline, textColor: BRAND.ink },
    headStyles: { fillColor: BRAND.primary, textColor: 255, halign: "left", fontStyle: "bold", fontSize: 9 },
    columnStyles: { 0: { cellWidth: tableWidth - 90 }, 1: { halign: "right", cellWidth: 90 } },
    alternateRowStyles: { fillColor: [250, 251, 253] },
  });
  const eY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  autoTable(doc, {
    startY: y,
    margin: { left: margin + tableWidth + 12 },
    tableWidth,
    head: [["Deductions", "Amount (INR)"]],
    body: [
      ...deductions.map((l) => [l.name, inr(l.amount).replace("₹", "")]),
      [{ content: "Total deductions", styles: { fontStyle: "bold" } }, { content: inr(slip.totalDeductions).replace("₹", ""), styles: { fontStyle: "bold", halign: "right" } }],
    ],
    styles: { font: "helvetica", fontSize: 9, cellPadding: 5, lineColor: BRAND.hairline, textColor: BRAND.ink },
    headStyles: { fillColor: BRAND.ai, textColor: 255, halign: "left", fontStyle: "bold", fontSize: 9 },
    columnStyles: { 0: { cellWidth: tableWidth - 90 }, 1: { halign: "right", cellWidth: 90 } },
    alternateRowStyles: { fillColor: [250, 251, 253] },
  });
  const dY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  y = Math.max(eY, dY) + 14;

  // ── Net pay banner ──────────────────────────────────────────────────────
  // Sanity check: measure label + value widths and shrink the value font
  // until both fit on one line with at least an 18pt gutter between them.
  doc.setFillColor(...BRAND.primary);
  doc.roundedRect(margin, y, W - margin * 2, 56, 8, 8, "F");
  doc.setTextColor(255, 255, 255);
  const netLabel = "NET PAY FOR THE MONTH";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(netLabel, margin + 16, y + 22);
  const labelW = doc.getTextWidth(netLabel);
  const netStr = rs(slip.net);
  doc.setFont("helvetica", "bold");
  let netSize = 18;
  doc.setFontSize(netSize);
  const bannerInner = (W - margin * 2) - 32; // total writable width
  while (netSize > 11 && doc.getTextWidth(netStr) + labelW + 18 > bannerInner) {
    netSize -= 0.5;
    doc.setFontSize(netSize);
  }
  doc.text(netStr, W - margin - 16, y + 32, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  // Wrap "amount in words" to remaining space so it never bleeds past the value.
  const wordsMaxW = bannerInner - 8;
  const wordsLines = doc.splitTextToSize(amountInWords(slip.net), wordsMaxW) as string[];
  doc.text(wordsLines.slice(0, 2), margin + 16, y + 42);
  y += 72;

  // ── Employer contributions + YTD ────────────────────────────────────────
  // autoTable handles wrapping per cell; pre-measure values and bump column
  // widths if the longest amount would otherwise overflow the default share.
  const amountStrs = [rs(slip.pfER), rs(slip.esiER), rs(slip.gratuityAccrual), rs(slip.ytdGross), rs(slip.ytdTds)];
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const widestAmount = Math.max(...amountStrs.map((s) => doc.getTextWidth(s)));
  const amountColW = Math.min(140, Math.max(72, widestAmount + 12));

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Employer contributions & accruals", "Amount (INR)", "Year-to-date", "Amount (INR)"]],
    body: [
      ["Employer PF", rs(slip.pfER), "YTD gross", rs(slip.ytdGross)],
      ["Employer ESI", rs(slip.esiER), "YTD TDS", rs(slip.ytdTds)],
      ["Gratuity accrual (this month)", rs(slip.gratuityAccrual), "Tax regime", (extra?.taxRegime ?? "new").toUpperCase()],
    ],
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 5, lineColor: BRAND.hairline, textColor: BRAND.ink, overflow: "linebreak" },
    headStyles: { fillColor: BRAND.surface, textColor: BRAND.ink, fontStyle: "bold", fontSize: 8.5, lineColor: BRAND.hairline, lineWidth: 0.5 },
    columnStyles: {
      1: { halign: "right", cellWidth: amountColW },
      3: { halign: "right", cellWidth: amountColW },
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;

  // ── Signature & footer ──────────────────────────────────────────────────
  if (y > H - 90) { doc.addPage(); y = margin; }
  doc.setDrawColor(...BRAND.hairline);
  doc.line(W - margin - 160, y + 20, W - margin, y + 20);
  doc.setTextColor(...BRAND.muted);
  doc.setFontSize(8);
  doc.text("Authorised signatory", W - margin, y + 32, { align: "right" });
  doc.text("This is a system-generated payslip. Signature not required.", margin, y + 32);

  // Page footer band
  doc.setFillColor(...BRAND.surface);
  doc.rect(0, H - 24, W, 24, "F");
  doc.setTextColor(...BRAND.muted);
  doc.setFontSize(7.5);
  doc.text(`${company.name} · Confidential · Generated ${new Date().toLocaleString("en-IN")}`, margin, H - 9);
  doc.text(`Page 1 of 1`, W - margin, H - 9, { align: "right" });

  return doc;
}

export function downloadPayslipPdf(ctx: PayslipPdfContext) {
  const doc = buildPayslipPdf(ctx);
  doc.save(`payslip-${ctx.slip.empId}-${ctx.slip.cycle}.pdf`);
}

export function openPayslipPdf(ctx: PayslipPdfContext) {
  const doc = buildPayslipPdf(ctx);
  const url = doc.output("bloburl");
  window.open(url as unknown as string, "_blank");
}

// Number → Indian-format words (for amount in words on net pay).
function amountInWords(num: number): string {
  if (!isFinite(num)) return "";
  const n = Math.round(Math.abs(num));
  if (n === 0) return "Rupees Zero only";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const twoDig = (x: number): string => x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`;
  const threeDig = (x: number): string => {
    const h = Math.floor(x / 100), r = x % 100;
    return `${h ? ones[h] + " Hundred" + (r ? " " : "") : ""}${r ? twoDig(r) : ""}`;
  };
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n / 100000) % 100);
  const thou = Math.floor((n / 1000) % 100);
  const hund = n % 1000;
  const parts = [
    crore ? `${twoDig(crore)} Crore` : "",
    lakh ? `${twoDig(lakh)} Lakh` : "",
    thou ? `${twoDig(thou)} Thousand` : "",
    hund ? threeDig(hund) : "",
  ].filter(Boolean);
  return `Rupees ${parts.join(" ")} only`;
}
