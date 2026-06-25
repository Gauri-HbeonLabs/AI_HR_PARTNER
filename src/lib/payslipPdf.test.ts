/**
 * Regression test: payslip PDF layout must not overflow column/banner widths
 * even with extreme employee names and 9+ digit currency amounts.
 *
 * Approach: instrument jsPDF's text() and getTextWidth() to capture every
 * draw call (string, x, y, font size, options). Then assert:
 *   1. No text call's rendered box escapes the page horizontal margins.
 *   2. The net-pay banner label + amount maintain a >= 12pt gutter
 *      (the layout aims for 18pt; we allow a small tolerance).
 *   3. Every "Rs. <amount>" call drawn inside the employer/YTD table
 *      stays inside the page printable area at its declared font size.
 */
import { describe, it, expect } from "vitest";
import { jsPDF } from "jspdf";
import { buildPayslipPdf, type PayslipPdfContext } from "./payslipPdf";
import type { Payslip } from "./payrollStore";

type Recorded = {
  text: string;
  x: number;
  y: number;
  size: number;
  align: "left" | "right" | "center";
  width: number; // measured at the font size that was active at draw time
};

function makeExtremeSlip(overrides: Partial<Payslip> = {}): Payslip {
  // 9-digit gross / net to stress the right-aligned amount columns.
  const big = 987_654_321;
  return {
    cycle: "2026-05",
    empId: "EMP-9999999999",
    empName:
      "Aarav Krishnamurthy Venkataramanaswamy Subrahmanyan Iyengar III",
    payGroupId: "PG-IN-CORP",
    workingDays: 31,
    paidDays: 31,
    lines: [
      { code: "BASIC", name: "Basic salary (extremely descriptive name to stress wrap)", kind: "earning", amount: big * 0.5 },
      { code: "HRA", name: "House Rent Allowance", kind: "earning", amount: big * 0.2 },
      { code: "SPL", name: "Special allowance", kind: "earning", amount: big * 0.3 },
      { code: "PF", name: "Provident Fund employee contribution", kind: "deduction", amount: 12_345_678 },
      { code: "TDS", name: "Tax Deducted at Source", kind: "deduction", amount: 87_654_321 },
    ],
    gross: big,
    totalDeductions: 99_999_999,
    net: big - 99_999_999,
    pfEE: 12_345_678,
    pfER: 12_345_678,
    esiEE: 1_234_567,
    esiER: 1_234_567,
    pt: 200,
    tds: 87_654_321,
    gratuityAccrual: 9_876_543,
    ytdGross: big * 7,
    ytdTds: big * 2,
    ...overrides,
  };
}

function instrument(doc: jsPDF) {
  const calls: Recorded[] = [];
  const origText = doc.text.bind(doc);
  // jsPDF tracks current font size in internal state; expose via getFontSize().
  doc.text = function patched(this: jsPDF, ...args: unknown[]) {
    const text = String(args[0]);
    const x = Number(args[1]);
    const y = Number(args[2]);
    const opts = (args[3] ?? {}) as { align?: "left" | "right" | "center" };
    const size = doc.getFontSize();
    const width = doc.getTextWidth(text);
    calls.push({
      text,
      x,
      y,
      size,
      align: opts.align ?? "left",
      width,
    });
    return origText(...(args as Parameters<typeof origText>));
  } as typeof doc.text;
  return calls;
}

function effectiveBox(c: Recorded): { left: number; right: number } {
  if (c.align === "right") return { left: c.x - c.width, right: c.x };
  if (c.align === "center") return { left: c.x - c.width / 2, right: c.x + c.width / 2 };
  return { left: c.x, right: c.x + c.width };
}

describe("payslip PDF layout (extreme inputs)", () => {
  const ctx: PayslipPdfContext = {
    slip: makeExtremeSlip(),
    employee: {
      id: "EMP-9999999999",
      n: "Aarav Krishnamurthy Venkataramanaswamy Subrahmanyan Iyengar III",
      dept: "Strategic Cross-Functional Platform Reliability Engineering",
      role: "Distinguished Principal Staff Engineer, Office of the CTO",
      doj: "2010-04-01",
      loc: "Bengaluru — Embassy TechVillage Tower B, 14th Floor",
    },
    extra: {
      pan: "AAAAA9999A",
      bankAccount: "00112233445566778899",
      bankName: "State Bank of India — Koramangala 8th Block Branch",
      aadhaar: "1234-5678-9012-3456",
      taxRegime: "new",
    } as PayslipPdfContext["extra"],
    group: {
      id: "PG-IN-CORP",
      name: "India · Corporate (extremely long pay group label for overflow tests)",
      cycle: "Monthly",
      payDay: 1,
      state: "Karnataka",
      description: "Bengaluru / Hyderabad / Delhi HQ",
    } as PayslipPdfContext["group"],
  };

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const calls = instrument(doc);
  buildPayslipPdf(ctx, doc);

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 36;

  it("no text call overflows the page horizontal margins", () => {
    const offenders = calls.filter((c) => {
      const box = effectiveBox(c);
      // 0.5pt rounding tolerance for autoTable's internal padding math.
      return box.left < -0.5 || box.right > pageW + 0.5;
    });
    expect(offenders, `overflowing draws:\n${JSON.stringify(offenders, null, 2)}`).toEqual([]);
  });

  it("net pay banner: label and amount keep a safe gutter and do not overlap", () => {
    const label = calls.find((c) => c.text === "NET PAY FOR THE MONTH");
    expect(label, "net pay label was not drawn").toBeDefined();
    // Net amount is the right-aligned "Rs. ..." drawn on the banner band.
    // It is the unique right-aligned Rs. value within ~12pt of the label baseline.
    const amount = calls.find(
      (c) =>
        c.align === "right" &&
        c.text.startsWith("Rs.") &&
        Math.abs(c.y - (label!.y + 10)) < 14,
    );
    expect(amount, "net pay amount was not drawn near the label").toBeDefined();

    const labelBox = effectiveBox(label!);
    const amountBox = effectiveBox(amount!);
    const gutter = amountBox.left - labelBox.right;
    expect(gutter, `label/amount overlap or too tight (gutter=${gutter}pt)`).toBeGreaterThanOrEqual(12);
    expect(amountBox.right).toBeLessThanOrEqual(pageW - margin);
  });

  it("every Rs. amount fits within the page printable area", () => {
    const rsCalls = calls.filter((c) => c.text.trim().startsWith("Rs."));
    expect(rsCalls.length).toBeGreaterThan(0);
    const offenders = rsCalls.filter((c) => {
      const box = effectiveBox(c);
      return box.left < margin - 1 || box.right > pageW - margin + 1;
    });
    expect(offenders, `Rs. amounts outside printable area:\n${JSON.stringify(offenders, null, 2)}`).toEqual([]);
  });

  it("employee card values do not run past the column gutter", () => {
    // Restrict to the card band: it starts at y=124 with 5 rows of 22pt.
    const cardTop = 120;
    const cardBottom = 124 + 5 * 22 + 6;
    const colRStart = pageW / 2 + 6;
    const leftValues = calls.filter(
      (c) =>
        c.y >= cardTop &&
        c.y <= cardBottom &&
        c.x < pageW / 2 &&
        c.align === "left" &&
        // Card values render at >=8pt bold; labels at 7.5pt. Catch both.
        c.size >= 7 &&
        c.size <= 10,
    );
    const offenders = leftValues.filter((c) => effectiveBox(c).right > colRStart - 4);
    expect(offenders, `left-column card values overrun gutter:\n${JSON.stringify(offenders, null, 2)}`).toEqual([]);
  });
});
