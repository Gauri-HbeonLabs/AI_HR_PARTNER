// CSV import/export for payroll data. Prototype-grade, comma-delimited with
// RFC4180-style quoting. Exposes flat row shapes for: employee master,
// monthly inputs, and payroll runs (payslips).

import { getAllEmployees, updateEmployee, type Employee } from "./employees";
import {
  PayrollAPI,
  type EmployeeExtra,
  type IndianState,
  type MonthlyInput,
  type PayrollRun,
} from "./payrollStore";

// ────────────────────────────────────────────────────────────────────────────
// CSV primitives
// ────────────────────────────────────────────────────────────────────────────

function escCell(v: unknown): string {
  if (v === undefined || v === null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | boolean | undefined | null)[][]): string {
  return rows.map((r) => r.map(escCell).join(",")).join("\r\n");
}

// Tiny RFC4180 parser.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else { inQuotes = false; }
      } else cell += c;
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c === "\r") { /* skip, handled by \n */ }
      else cell += c;
    }
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ""));
}

export function rowsToObjects(rows: string[][]): Record<string, string>[] {
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const o: Record<string, string> = {};
    headers.forEach((h, i) => { o[h] = (r[i] ?? "").trim(); });
    return o;
  });
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ────────────────────────────────────────────────────────────────────────────
// Employee master
// ────────────────────────────────────────────────────────────────────────────

const MASTER_HEADERS = [
  "id", "name", "role", "dept", "loc", "status", "email", "phone", "joined",
  "manager", "band", "ctc", "pf", "uan", "esic",
  // extras
  "payGroupId", "dob", "gender", "marital", "bloodGroup", "pan", "aadhaar", "address",
  "bankName", "bankAccount", "ifsc",
  "pfOptIn", "esiApplicable", "ptState", "taxRegime",
] as const;

export function exportEmployeeMasterCsv(extras: Record<string, EmployeeExtra>): string {
  const emps = getAllEmployees();
  const rows: (string | number | undefined)[][] = [MASTER_HEADERS.slice()];
  for (const e of emps) {
    const x = extras[e.id];
    rows.push([
      e.id, e.n, e.role, e.dept, e.loc, e.status, e.email, e.phone, e.joined,
      e.manager, e.band, e.ctc, e.pf, e.uan, e.esic,
      x?.payGroupId, x?.dob, x?.gender, x?.marital, x?.bloodGroup, x?.pan, x?.aadhaar, x?.address,
      x?.bankName, x?.bankAccount, x?.ifsc,
      x?.pfOptIn ? "true" : "false",
      x?.esiApplicable ? "true" : "false",
      x?.ptState, x?.taxRegime,
    ]);
  }
  return toCsv(rows);
}

export type ImportReport = { ok: number; skipped: number; errors: string[]; resolved?: number };

export function importEmployeeMasterCsv(text: string): ImportReport {
  const rep: ImportReport = { ok: 0, skipped: 0, errors: [] };
  const objs = rowsToObjects(parseCsv(text));
  const known = new Set(getAllEmployees().map((e) => e.id));
  for (const [idx, o] of objs.entries()) {
    const id = o.id?.trim();
    if (!id) { rep.skipped++; rep.errors.push(`Row ${idx + 2}: missing id`); continue; }
    if (!known.has(id)) { rep.skipped++; rep.errors.push(`Row ${idx + 2}: unknown employee ${id}`); continue; }

    const empPatch: Partial<Employee> = {};
    const fields: (keyof Employee)[] = ["role", "dept", "loc", "email", "phone", "joined", "manager", "band", "ctc", "pf", "uan", "esic"];
    for (const f of fields) if (o[f] !== undefined && o[f] !== "") (empPatch as any)[f] = o[f];
    if (o.name) empPatch.n = o.name;
    if (o.status === "Active" || o.status === "Probation" || o.status === "On Leave") empPatch.status = o.status;
    if (Object.keys(empPatch).length) updateEmployee(id, empPatch, "CSV import");

    const xPatch: Partial<EmployeeExtra> = {};
    const xStr: (keyof EmployeeExtra)[] = ["payGroupId", "dob", "bloodGroup", "pan", "aadhaar", "address", "bankName", "bankAccount", "ifsc"];
    for (const f of xStr) if (o[f as string]) (xPatch as any)[f] = o[f as string];
    if (o.gender === "Male" || o.gender === "Female" || o.gender === "Other") xPatch.gender = o.gender;
    if (o.marital === "Single" || o.marital === "Married" || o.marital === "Other") xPatch.marital = o.marital;
    if (o.taxRegime === "old" || o.taxRegime === "new") xPatch.taxRegime = o.taxRegime;
    if (o.pfOptIn) xPatch.pfOptIn = /^(true|1|yes)$/i.test(o.pfOptIn);
    if (o.esiApplicable) xPatch.esiApplicable = /^(true|1|yes)$/i.test(o.esiApplicable);
    if (o.ptState) xPatch.ptState = o.ptState as IndianState;
    if (Object.keys(xPatch).length) PayrollAPI.updateExtra(id, xPatch);

    rep.ok++;
  }
  return rep;
}

// ────────────────────────────────────────────────────────────────────────────
// Monthly inputs
// ────────────────────────────────────────────────────────────────────────────

const INPUT_HEADERS = ["cycle", "empId", "lopDays", "overtimeHours", "arrears", "oneTime"] as const;

function serialiseOneTime(items: MonthlyInput["oneTime"]): string {
  return items.map((o) => `${o.code}:${o.amount}${o.label ? `:${o.label}` : ""}`).join("|");
}
function parseOneTime(s: string): MonthlyInput["oneTime"] {
  if (!s) return [];
  return s.split("|").map((piece) => {
    const [code, amount, label] = piece.split(":");
    return { code: (code ?? "").trim(), amount: Number(amount ?? 0), label: label?.trim() };
  }).filter((o) => o.code);
}

export function exportMonthlyInputsCsv(inputs: MonthlyInput[], cycle?: string): string {
  const rows: (string | number)[][] = [INPUT_HEADERS.slice()];
  for (const i of inputs) {
    if (cycle && i.cycle !== cycle) continue;
    rows.push([i.cycle, i.empId, i.lopDays, i.overtimeHours, i.arrears ?? 0, serialiseOneTime(i.oneTime)]);
  }
  return toCsv(rows);
}

// Build lookup indexes from the Employee Master so monthly-input rows can
// omit empId and identify the employee by name / email / UAN / PAN instead.
function buildEmployeeIndex() {
  const all = getAllEmployees();
  const byId = new Map<string, string>();
  const byEmail = new Map<string, string>();
  const byName = new Map<string, string>();
  const byUan = new Map<string, string>();
  const nameDupes = new Set<string>();
  for (const e of all) {
    byId.set(e.id.toLowerCase(), e.id);
    if (e.email) byEmail.set(e.email.toLowerCase().trim(), e.id);
    const n = e.n.toLowerCase().trim();
    if (byName.has(n)) nameDupes.add(n); else byName.set(n, e.id);
    if (e.uan && e.uan !== "—") byUan.set(e.uan.replace(/\s+/g, ""), e.id);
  }
  return { byId, byEmail, byName, byUan, nameDupes };
}

function resolveEmpId(o: Record<string, string>, idx: ReturnType<typeof buildEmployeeIndex>): { id?: string; reason?: string } {
  const raw = (o.empId || o.id || "").trim();
  if (raw) {
    const hit = idx.byId.get(raw.toLowerCase());
    return hit ? { id: hit } : { reason: `unknown empId ${raw}` };
  }
  const email = (o.email || "").trim().toLowerCase();
  if (email) {
    const hit = idx.byEmail.get(email);
    if (hit) return { id: hit };
    return { reason: `unknown email ${email}` };
  }
  const uan = (o.uan || "").replace(/\s+/g, "");
  if (uan) {
    const hit = idx.byUan.get(uan);
    if (hit) return { id: hit };
    return { reason: `unknown UAN ${uan}` };
  }
  const name = (o.name || o.empName || "").trim().toLowerCase();
  if (name) {
    if (idx.nameDupes.has(name)) return { reason: `ambiguous name "${name}" — provide empId or email` };
    const hit = idx.byName.get(name);
    if (hit) return { id: hit };
    return { reason: `unknown name "${name}"` };
  }
  return { reason: "missing empId / email / uan / name" };
}

export function importMonthlyInputsCsv(text: string): ImportReport {
  const rep: ImportReport = { ok: 0, skipped: 0, errors: [] };
  const objs = rowsToObjects(parseCsv(text));
  const idx = buildEmployeeIndex();
  let resolved = 0;
  for (const [i, o] of objs.entries()) {
    const rowNum = i + 2;
    if (!o.cycle) { rep.skipped++; rep.errors.push(`Row ${rowNum}: missing cycle`); continue; }
    if (!/^\d{4}-\d{2}$/.test(o.cycle)) { rep.skipped++; rep.errors.push(`Row ${rowNum}: invalid cycle ${o.cycle}`); continue; }
    const { id: empId, reason } = resolveEmpId(o, idx);
    if (!empId) { rep.skipped++; rep.errors.push(`Row ${rowNum}: ${reason}`); continue; }
    if (!o.empId?.trim()) resolved++;
    PayrollAPI.upsertInput({
      cycle: o.cycle,
      empId,
      lopDays: Number(o.lopDays || 0),
      overtimeHours: Number(o.overtimeHours || 0),
      arrears: Number(o.arrears || 0),
      oneTime: parseOneTime(o.oneTime || ""),
    });
    rep.ok++;
  }
  rep.resolved = resolved;
  return rep;
}

// ────────────────────────────────────────────────────────────────────────────
// Payroll runs (read-only export — locked snapshots)
// ────────────────────────────────────────────────────────────────────────────

const RUN_HEADERS = [
  "runId", "cycle", "payGroupId", "status", "empId", "empName",
  "workingDays", "paidDays", "gross", "pfEE", "pfER", "esiEE", "esiER",
  "pt", "tds", "loanEmi", "totalDeductions", "net", "ytdGross", "ytdTds",
] as const;

function loanEmiOf(p: PayrollRun["payslips"][number]): number {
  return p.lines.filter((l) => l.code === "LOAN").reduce((s, l) => s + l.amount, 0);
}

export function exportRunCsv(run: PayrollRun): string {
  const rows: (string | number)[][] = [RUN_HEADERS.slice()];
  for (const p of run.payslips) {
    rows.push([
      run.id, run.cycle, run.payGroupId, run.status, p.empId, p.empName,
      p.workingDays, p.paidDays, p.gross, p.pfEE, p.pfER, p.esiEE, p.esiER,
      p.pt, p.tds, loanEmiOf(p), p.totalDeductions, p.net, p.ytdGross, p.ytdTds,
    ]);
  }
  return toCsv(rows);
}

export function exportAllRunsCsv(runs: PayrollRun[]): string {
  const rows: (string | number)[][] = [RUN_HEADERS.slice()];
  for (const r of runs) {
    for (const p of r.payslips) {
      rows.push([
        r.id, r.cycle, r.payGroupId, r.status, p.empId, p.empName,
        p.workingDays, p.paidDays, p.gross, p.pfEE, p.pfER, p.esiEE, p.esiER,
        p.pt, p.tds, loanEmiOf(p), p.totalDeductions, p.net, p.ytdGross, p.ytdTds,
      ]);
    }
  }
  return toCsv(rows);
}

// ────────────────────────────────────────────────────────────────────────────
// CSV templates (header row + a single example row to guide users)
// ────────────────────────────────────────────────────────────────────────────

export function employeeMasterTemplateCsv(): string {
  const example = [
    "EMP-1002", "Priya Nair", "Chief People Officer", "HR", "Bengaluru", "Active",
    "priya.nair@oncloud.in", "+91 98450 11002", "12 Mar 2019",
    "Aarav Mehta", "L7 — Executive", "₹68.4 LPA",
    "KN/BNG/00123/0001002", "100456789012", "—",
    "PG-DEFAULT", "1985-04-12", "Female", "Married", "O+", "ABCDE1234F", "1234 5678 9012",
    "12 MG Road, Bengaluru 560001",
    "HDFC Bank", "50100123456789", "HDFC0000123",
    "true", "false", "Karnataka", "new",
  ];
  return toCsv([MASTER_HEADERS.slice(), example]);
}

export function monthlyInputsTemplateCsv(cycle?: string): string {
  const c = cycle && /^\d{4}-\d{2}$/.test(cycle) ? cycle : new Date().toISOString().slice(0, 7);
  // Headers include optional identifier columns — empId is filled in from
  // the Employee Master when left blank, by matching email / uan / name.
  const headers = ["cycle", "empId", "email", "name", "uan", "lopDays", "overtimeHours", "arrears", "oneTime"];
  const rows = [
    [c, "EMP-1002", "", "", "", "0", "0", "0", "BONUS:5000:Spot bonus|REIMB:1200:Travel"],
    [c, "", "vikram.singh@oncloud.in", "", "", "1", "4", "0", ""],
    [c, "", "", "Anjali Reddy", "", "0", "0", "2500", "REIMB:800:Internet"],
  ];
  return toCsv([headers, ...rows]);
}

export function payrollRunsTemplateCsv(): string {
  const example = [
    "RUN-2025-09-PG-DEFAULT", "2025-09", "PG-DEFAULT", "locked", "EMP-1002", "Priya Nair",
    "30", "30", "570000", "1800", "1800", "0", "0",
    "200", "120000", "0", "122000", "448000", "5130000", "1080000",
  ];
  return toCsv([RUN_HEADERS.slice(), example]);
}
