// Payroll prototype store — India statutory rules (FY Apr–Mar). Local mock only.
// Persists to localStorage. Subscribes via useSyncExternalStore.

import { useSyncExternalStore } from "react";
import { employees as baseEmployees } from "./employees";

// ──────────────────────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────────────────────

export type PayGroup = {
  id: string;
  name: string;
  cycle: "Monthly";
  payDay: number; // day-of-month
  state: IndianState;
  description?: string;
};

export type IndianState =
  | "Karnataka" | "Maharashtra" | "Tamil Nadu" | "Telangana" | "Delhi"
  | "West Bengal" | "Gujarat" | "Kerala" | "Andhra Pradesh" | "Madhya Pradesh";

export type ComponentKind = "earning" | "deduction" | "reimbursement";
export type CalcMode = "fixed" | "percent_basic" | "percent_ctc" | "formula" | "slab";

export type PayComponent = {
  id: string;
  code: string;       // e.g. BASIC, HRA, SPL, PF_EE, PT
  name: string;
  kind: ComponentKind;
  calc: CalcMode;
  amount?: number;    // for fixed
  percent?: number;   // for percent_basic / percent_ctc (e.g. 40 = 40%)
  formula?: string;   // human-readable formula text (prototype: not evaluated)
  taxable: boolean;
  partOfCtc: boolean;
  statutory?: "PF_EE" | "PF_ER" | "ESI_EE" | "ESI_ER" | "PT" | "TDS" | "GRATUITY";
  order: number;
};

export type EmployeeExtra = {
  empId: string;
  payGroupId?: string;
  // Personal
  dob?: string;            // YYYY-MM-DD
  gender?: "Male" | "Female" | "Other";
  marital?: "Single" | "Married" | "Other";
  bloodGroup?: string;
  pan?: string;
  aadhaar?: string;        // last-4 only in prototype
  address?: string;
  // Bank
  bankName?: string;
  bankAccount?: string;
  ifsc?: string;
  // Statutory
  pfOptIn?: boolean;
  esiApplicable?: boolean; // auto: gross ≤ 21000
  ptState?: IndianState;
  taxRegime?: "old" | "new";
  // Resume / photo
  photoUrl?: string;
  resumeName?: string;
  // Lists
  qualifications: Qualification[];
  trainings: Training[];
  languages: LanguageSkill[];
  prevEmployment: PrevJob[];
  family: FamilyMember[];
  emergency: EmergencyContact[];
  nominees: Nominee[];
};

export type Qualification = { id: string; degree: string; institute: string; year: string; grade?: string };
export type Training = { id: string; title: string; provider: string; date: string; cert?: string };
export type LanguageSkill = { id: string; language: string; read: boolean; write: boolean; speak: boolean };
export type PrevJob = { id: string; company: string; role: string; from: string; to: string; lastCtc?: string };
export type FamilyMember = { id: string; name: string; relation: string; dob?: string; dependent: boolean };
export type EmergencyContact = { id: string; name: string; relation: string; phone: string };
export type Nominee = { id: string; name: string; relation: string; share: number; scheme: "PF" | "Gratuity" | "Insurance" };

export type Loan = {
  id: string;
  empId: string;
  kind: "Salary advance" | "Personal loan" | "Festival advance";
  principal: number;
  emi: number;
  startCycle: string;     // YYYY-MM
  remaining: number;      // outstanding principal
  status: "active" | "closed";
};

export type MonthlyInput = {
  cycle: string;          // YYYY-MM
  empId: string;
  lopDays: number;
  overtimeHours: number;
  oneTime: { code: string; amount: number; label?: string }[]; // earnings or deductions
  arrears?: number;
};

export type PayslipLine = { code: string; name: string; kind: ComponentKind | "statutory"; amount: number };
export type Payslip = {
  cycle: string;
  empId: string;
  empName: string;
  payGroupId: string;
  workingDays: number;
  paidDays: number;
  lines: PayslipLine[];
  gross: number;
  totalDeductions: number;
  net: number;
  pfEE: number; pfER: number;
  esiEE: number; esiER: number;
  pt: number;
  tds: number;
  gratuityAccrual: number;
  ytdGross: number;
  ytdTds: number;
};

export type PayrollRun = {
  id: string;
  cycle: string;          // YYYY-MM
  payGroupId: string;
  status: "draft" | "locked" | "disbursed";
  ts: number;
  payslips: Payslip[];
  totals: { gross: number; net: number; pf: number; esi: number; pt: number; tds: number; headcount: number };
};

// ──────────────────────────────────────────────────────────────────────────────
// Defaults
// ──────────────────────────────────────────────────────────────────────────────

const DEFAULT_GROUPS: PayGroup[] = [
  { id: "PG-IN-MFG", name: "India · Manufacturing", cycle: "Monthly", payDay: 1, state: "Maharashtra", description: "Pune & Mumbai plants" },
  { id: "PG-IN-CORP", name: "India · Corporate", cycle: "Monthly", payDay: 1, state: "Karnataka", description: "Bengaluru / Hyderabad / Delhi HQ" },
];

const DEFAULT_COMPONENTS: PayComponent[] = [
  { id: "C-BASIC", code: "BASIC", name: "Basic salary", kind: "earning", calc: "percent_ctc", percent: 50, taxable: true, partOfCtc: true, order: 1 },
  { id: "C-HRA",   code: "HRA",   name: "House rent allowance", kind: "earning", calc: "percent_basic", percent: 40, taxable: true, partOfCtc: true, order: 2 },
  { id: "C-SPL",   code: "SPL",   name: "Special allowance", kind: "earning", calc: "formula", formula: "CTC/12 − BASIC − HRA − employer statutory", taxable: true, partOfCtc: true, order: 3 },
  { id: "C-CONV",  code: "CONV",  name: "Conveyance", kind: "earning", calc: "fixed", amount: 1600, taxable: true, partOfCtc: true, order: 4 },
  { id: "C-PFER",  code: "PF_ER", name: "PF — Employer", kind: "deduction", calc: "percent_basic", percent: 12, taxable: false, partOfCtc: true, statutory: "PF_ER", order: 50 },
  { id: "C-PFEE",  code: "PF_EE", name: "PF — Employee", kind: "deduction", calc: "percent_basic", percent: 12, taxable: false, partOfCtc: false, statutory: "PF_EE", order: 51 },
  { id: "C-ESIEE", code: "ESI_EE", name: "ESI — Employee", kind: "deduction", calc: "formula", formula: "0.75% of gross (if gross ≤ ₹21,000)", taxable: false, partOfCtc: false, statutory: "ESI_EE", order: 52 },
  { id: "C-ESIER", code: "ESI_ER", name: "ESI — Employer", kind: "deduction", calc: "formula", formula: "3.25% of gross (if gross ≤ ₹21,000)", taxable: false, partOfCtc: true, statutory: "ESI_ER", order: 53 },
  { id: "C-PT",    code: "PT",    name: "Professional tax", kind: "deduction", calc: "slab", formula: "State slab", taxable: false, partOfCtc: false, statutory: "PT", order: 54 },
  { id: "C-TDS",   code: "TDS",   name: "Income tax (TDS)", kind: "deduction", calc: "slab", formula: "FY slab (old/new)", taxable: false, partOfCtc: false, statutory: "TDS", order: 55 },
];

// Professional tax slabs — monthly, prototype values per state.
export const PT_SLABS: Record<IndianState, { upto: number; tax: number }[]> = {
  Karnataka:   [{ upto: 25000, tax: 0 }, { upto: Infinity, tax: 200 }],
  Maharashtra: [{ upto: 7500, tax: 0 }, { upto: 10000, tax: 175 }, { upto: Infinity, tax: 200 }],
  "Tamil Nadu":[{ upto: 21000, tax: 0 }, { upto: 30000, tax: 135 }, { upto: 45000, tax: 315 }, { upto: 60000, tax: 690 }, { upto: 75000, tax: 1025 }, { upto: Infinity, tax: 1250 }],
  Telangana:   [{ upto: 15000, tax: 0 }, { upto: 20000, tax: 150 }, { upto: Infinity, tax: 200 }],
  Delhi:       [{ upto: Infinity, tax: 0 }],
  "West Bengal":[{ upto: 10000, tax: 0 }, { upto: 15000, tax: 110 }, { upto: 25000, tax: 130 }, { upto: 40000, tax: 150 }, { upto: Infinity, tax: 200 }],
  Gujarat:     [{ upto: 12000, tax: 0 }, { upto: Infinity, tax: 200 }],
  Kerala:      [{ upto: 11999, tax: 0 }, { upto: Infinity, tax: 208 }],
  "Andhra Pradesh":[{ upto: 15000, tax: 0 }, { upto: 20000, tax: 150 }, { upto: Infinity, tax: 200 }],
  "Madhya Pradesh":[{ upto: 18750, tax: 0 }, { upto: Infinity, tax: 208 }],
};

// FY 2025-26 slabs (annual, INR), simplified.
export const TAX_SLABS_NEW = [
  { upto: 300000, rate: 0 },
  { upto: 600000, rate: 0.05 },
  { upto: 900000, rate: 0.10 },
  { upto: 1200000, rate: 0.15 },
  { upto: 1500000, rate: 0.20 },
  { upto: Infinity, rate: 0.30 },
];
export const TAX_SLABS_OLD = [
  { upto: 250000, rate: 0 },
  { upto: 500000, rate: 0.05 },
  { upto: 1000000, rate: 0.20 },
  { upto: Infinity, rate: 0.30 },
];

// ──────────────────────────────────────────────────────────────────────────────
// Persistence
// ──────────────────────────────────────────────────────────────────────────────

const KEYS = {
  groups: "oncloud:pay-groups:v1",
  components: "oncloud:pay-components:v1",
  extras: "oncloud:emp-extras:v1",
  loans: "oncloud:loans:v1",
  inputs: "oncloud:monthly-inputs:v1",
  runs: "oncloud:payroll-runs:v1",
};

function load<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try { const v = window.localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; }
}
function persist() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEYS.groups, JSON.stringify(payGroups));
    localStorage.setItem(KEYS.components, JSON.stringify(components));
    localStorage.setItem(KEYS.extras, JSON.stringify(extras));
    localStorage.setItem(KEYS.loans, JSON.stringify(loans));
    localStorage.setItem(KEYS.inputs, JSON.stringify(monthlyInputs));
    localStorage.setItem(KEYS.runs, JSON.stringify(runs));
  } catch { /* ignore */ }
}

let payGroups: PayGroup[]      = load(KEYS.groups, DEFAULT_GROUPS);
let components: PayComponent[] = load(KEYS.components, DEFAULT_COMPONENTS);
let extras: Record<string, EmployeeExtra> = load(KEYS.extras, seedExtras());
let loans: Loan[]              = load(KEYS.loans, seedLoans());
let monthlyInputs: MonthlyInput[] = load(KEYS.inputs, []);
let runs: PayrollRun[]         = load(KEYS.runs, []);

const listeners = new Set<() => void>();
function emit() { persist(); for (const l of listeners) l(); }

function seedExtras(): Record<string, EmployeeExtra> {
  const map: Record<string, EmployeeExtra> = {};
  for (const e of baseEmployees) {
    const isMfg = e.dept === "Manufacturing" || e.dept === "Quality" || e.dept === "Logistics";
    map[e.id] = {
      empId: e.id,
      payGroupId: isMfg ? "PG-IN-MFG" : "PG-IN-CORP",
      pfOptIn: true,
      esiApplicable: e.esic !== "—" && e.esic !== undefined,
      ptState: e.loc === "Bengaluru" ? "Karnataka" : e.loc === "Pune" || e.loc === "Mumbai" ? "Maharashtra" : e.loc === "Hyderabad" ? "Telangana" : e.loc === "Delhi" ? "Delhi" : "Karnataka",
      taxRegime: "new",
      gender: e.n.endsWith("a") || e.n.includes("Diya") || e.n.includes("Sneha") || e.n.includes("Meera") ? "Female" : "Male",
      pan: `ABCPE${e.id.slice(-4)}K`,
      aadhaar: `XXXX-XXXX-${e.id.slice(-4)}`,
      bankName: "HDFC Bank",
      bankAccount: `5012${e.id.slice(-7).padStart(7, "0")}`,
      ifsc: "HDFC0001234",
      qualifications: [{ id: "q1", degree: "B.Tech", institute: "VIT Vellore", year: "2017", grade: "8.4 CGPA" }],
      trainings: [{ id: "t1", title: "POSH refresher", provider: "Internal L&D", date: "2025-06-12" }],
      languages: [
        { id: "l1", language: "English", read: true, write: true, speak: true },
        { id: "l2", language: "Hindi", read: true, write: true, speak: true },
      ],
      prevEmployment: [{ id: "p1", company: "Wipro", role: "Engineer", from: "2017-07", to: "2020-03", lastCtc: "₹6.4 LPA" }],
      family: [{ id: "f1", name: "Ramesh " + e.n.split(" ").slice(-1)[0], relation: "Father", dob: "1962-05-14", dependent: true }],
      emergency: [{ id: "e1", name: "Spouse", relation: "Spouse", phone: e.phone ?? "+91 90000 00000" }],
      nominees: [{ id: "n1", name: "Spouse", relation: "Spouse", share: 100, scheme: "PF" }],
    };
  }
  return map;
}

function seedLoans(): Loan[] {
  return [
    { id: "L-001", empId: "EMP-1024", kind: "Personal loan", principal: 200000, emi: 8500, startCycle: "2025-04", remaining: 153000, status: "active" },
    { id: "L-002", empId: "EMP-1031", kind: "Salary advance", principal: 30000, emi: 5000, startCycle: "2026-07", remaining: 15000, status: "active" },
  ];
}

// ──────────────────────────────────────────────────────────────────────────────
// CTC parsing helpers (e.g. "₹14.2 LPA" → 1420000)
// ──────────────────────────────────────────────────────────────────────────────

export function parseCtcLpa(ctc?: string): number {
  if (!ctc) return 0;
  const m = /([\d.]+)\s*LPA/i.exec(ctc);
  if (m) return Math.round(parseFloat(m[1]) * 100000);
  const n = /[\d,]+/.exec(ctc);
  return n ? parseInt(n[0].replace(/,/g, ""), 10) : 0;
}

export function inr(n: number): string {
  if (!isFinite(n)) return "—";
  const sign = n < 0 ? "-" : "";
  const a = Math.round(Math.abs(n));
  const s = a.toString();
  // Indian grouping
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3 : last3;
  return `${sign}₹${grouped}`;
}

// ──────────────────────────────────────────────────────────────────────────────
// Computations
// ──────────────────────────────────────────────────────────────────────────────

export function ptForState(state: IndianState, gross: number): number {
  const slabs = PT_SLABS[state] ?? [];
  for (const s of slabs) if (gross <= s.upto) return s.tax;
  return 0;
}

function computeTax(annualTaxable: number, regime: "old" | "new"): number {
  const standardDed = 50000;
  const taxable = Math.max(0, annualTaxable - standardDed);
  // Rebate u/s 87A (new regime FY25-26: up to 7L taxable)
  if (regime === "new" && taxable <= 700000) return 0;
  if (regime === "old" && taxable <= 500000) return 0;
  const slabs = regime === "new" ? TAX_SLABS_NEW : TAX_SLABS_OLD;
  let tax = 0; let prev = 0;
  for (const s of slabs) {
    if (taxable > prev) {
      const span = Math.min(taxable, s.upto) - prev;
      tax += span * s.rate;
      prev = s.upto;
    } else break;
  }
  return Math.round(tax * 1.04); // 4% cess
}

export type RunOptions = {
  cycle: string;          // YYYY-MM
  payGroupId: string;
  workingDays?: number;   // default 30
};

export function runPayroll(opts: RunOptions): PayrollRun {
  const workingDays = opts.workingDays ?? 30;
  const group = payGroups.find((g) => g.id === opts.payGroupId);
  if (!group) throw new Error("Pay group not found");

  const empExtras = Object.values(extras).filter((x) => x.payGroupId === opts.payGroupId);
  const emps = empExtras
    .map((x) => baseEmployees.find((e) => e.id === x.empId))
    .filter(Boolean) as typeof baseEmployees;

  const payslips: Payslip[] = emps.map((emp) => {
    const ex = extras[emp.id]!;
    const annualCtc = parseCtcLpa(emp.ctc);
    const monthlyCtc = annualCtc / 12;
    const input = monthlyInputs.find((i) => i.cycle === opts.cycle && i.empId === emp.id);
    const lopDays = input?.lopDays ?? 0;
    const paidDays = Math.max(0, workingDays - lopDays);
    const ratio = paidDays / workingDays;

    // Earnings
    const basic = Math.round(monthlyCtc * 0.5 * ratio);
    const hra = Math.round(basic * 0.4);
    const conv = Math.round(1600 * ratio);
    // employer statutory (for SPL residual calc)
    const pfER = Math.round(basic * 0.12);
    const grossPreSpl = basic + hra + conv;
    const splResidual = Math.max(0, Math.round(monthlyCtc * ratio - basic - hra - conv - pfER - Math.round(monthlyCtc * 0.0481))); // gratuity ~4.81% basic
    const spl = splResidual;
    const gross = basic + hra + conv + spl;

    // Deductions
    const pfEE = ex.pfOptIn ? Math.round(Math.min(basic, 15000) * 0.12) : 0;
    const esiApplicable = gross <= 21000;
    const esiEE = esiApplicable ? Math.round(gross * 0.0075) : 0;
    const esiER = esiApplicable ? Math.round(gross * 0.0325) : 0;
    const pt = ptForState(ex.ptState ?? group.state, gross);

    // Loan EMI
    const empLoans = loans.filter((l) => l.empId === emp.id && l.status === "active");
    const loanEmi = empLoans.reduce((s, l) => s + Math.min(l.emi, l.remaining), 0);

    // One-time
    const oneTimeEarnings = (input?.oneTime ?? []).filter((o) => o.amount > 0).reduce((s, o) => s + o.amount, 0);
    const oneTimeDeductions = (input?.oneTime ?? []).filter((o) => o.amount < 0).reduce((s, o) => s - o.amount, 0);
    const arrears = input?.arrears ?? 0;

    // Tax — annualised projection
    const annualTaxable = (basic + hra + spl + conv) * 12 + arrears * 12;
    const annualTax = computeTax(annualTaxable, ex.taxRegime ?? "new");
    const tds = Math.round(annualTax / 12);

    const gratuityAccrual = Math.round(basic * 0.0481);

    const adjustedGross = gross + oneTimeEarnings + arrears;
    const totalDeductions = pfEE + esiEE + pt + tds + loanEmi + oneTimeDeductions;
    const net = adjustedGross - totalDeductions;

    const lines: PayslipLine[] = [
      { code: "BASIC", name: "Basic", kind: "earning", amount: basic },
      { code: "HRA", name: "HRA", kind: "earning", amount: hra },
      { code: "CONV", name: "Conveyance", kind: "earning", amount: conv },
      { code: "SPL", name: "Special allowance", kind: "earning", amount: spl },
      ...(arrears ? [{ code: "ARREAR", name: "Arrears", kind: "earning" as const, amount: arrears }] : []),
      ...(input?.oneTime ?? []).map<PayslipLine>((o) => ({ code: o.code, name: o.label ?? o.code, kind: o.amount >= 0 ? "earning" : "deduction", amount: Math.abs(o.amount) })),
      { code: "PF_EE", name: "PF (employee)", kind: "deduction", amount: pfEE },
      ...(esiEE ? [{ code: "ESI_EE", name: "ESI (employee)", kind: "deduction" as const, amount: esiEE }] : []),
      { code: "PT", name: "Professional tax", kind: "deduction", amount: pt },
      { code: "TDS", name: "Income tax (TDS)", kind: "deduction", amount: tds },
      ...(loanEmi ? [{ code: "LOAN", name: "Loan EMI", kind: "deduction" as const, amount: loanEmi }] : []),
    ];

    // YTD (sum of past runs in same FY)
    const fyStart = fyStartFor(opts.cycle);
    const ytdSlips = runs
      .filter((r) => r.payGroupId === opts.payGroupId && r.cycle >= fyStart && r.cycle < opts.cycle)
      .flatMap((r) => r.payslips.filter((p) => p.empId === emp.id));
    const ytdGross = ytdSlips.reduce((s, p) => s + p.gross, 0) + adjustedGross;
    const ytdTds = ytdSlips.reduce((s, p) => s + p.tds, 0) + tds;

    return {
      cycle: opts.cycle, empId: emp.id, empName: emp.n, payGroupId: opts.payGroupId,
      workingDays, paidDays, lines,
      gross: adjustedGross, totalDeductions, net,
      pfEE, pfER, esiEE, esiER, pt, tds, gratuityAccrual,
      ytdGross, ytdTds,
    };
  });

  const totals = payslips.reduce((acc, p) => ({
    gross: acc.gross + p.gross,
    net: acc.net + p.net,
    pf: acc.pf + p.pfEE + p.pfER,
    esi: acc.esi + p.esiEE + p.esiER,
    pt: acc.pt + p.pt,
    tds: acc.tds + p.tds,
    headcount: acc.headcount + 1,
  }), { gross: 0, net: 0, pf: 0, esi: 0, pt: 0, tds: 0, headcount: 0 });

  const run: PayrollRun = {
    id: `RUN-${opts.cycle}-${opts.payGroupId}-${Date.now().toString(36)}`,
    cycle: opts.cycle, payGroupId: opts.payGroupId, status: "draft", ts: Date.now(),
    payslips, totals,
  };
  return run;
}

function fyStartFor(cycle: string): string {
  const [y, m] = cycle.split("-").map(Number);
  return m >= 4 ? `${y}-04` : `${y - 1}-04`;
}

// ──────────────────────────────────────────────────────────────────────────────
// Mutations
// ──────────────────────────────────────────────────────────────────────────────

export const PayrollAPI = {
  // Pay groups
  upsertGroup(g: PayGroup) { payGroups = [...payGroups.filter((x) => x.id !== g.id), g]; emit(); },
  deleteGroup(id: string) { payGroups = payGroups.filter((g) => g.id !== id); emit(); },
  // Components
  upsertComponent(c: PayComponent) { components = [...components.filter((x) => x.id !== c.id), c].sort((a, b) => a.order - b.order); emit(); },
  deleteComponent(id: string) { components = components.filter((c) => c.id !== id); emit(); },
  // Extras
  updateExtra(empId: string, patch: Partial<EmployeeExtra>) {
    const cur = extras[empId];
    if (!cur) return;
    extras = { ...extras, [empId]: { ...cur, ...patch } };
    emit();
  },
  // Loans
  addLoan(l: Loan) { loans = [...loans, l]; emit(); },
  updateLoan(id: string, patch: Partial<Loan>) { loans = loans.map((l) => l.id === id ? { ...l, ...patch } : l); emit(); },
  // Monthly inputs
  upsertInput(i: MonthlyInput) {
    monthlyInputs = [...monthlyInputs.filter((x) => !(x.cycle === i.cycle && x.empId === i.empId)), i];
    emit();
  },
  // Runs
  saveRun(r: PayrollRun) {
    runs = [...runs.filter((x) => !(x.cycle === r.cycle && x.payGroupId === r.payGroupId)), r];
    // amortise loans
    if (r.status === "locked" || r.status === "disbursed") {
      const updated = loans.map((l) => {
        const slip = r.payslips.find((p) => p.empId === l.empId);
        if (!slip) return l;
        const emi = Math.min(l.emi, l.remaining);
        const remaining = Math.max(0, l.remaining - emi);
        return { ...l, remaining, status: remaining === 0 ? "closed" as const : l.status };
      });
      loans = updated;
    }
    emit();
  },
  setRunStatus(runId: string, status: PayrollRun["status"]) {
    runs = runs.map((r) => r.id === runId ? { ...r, status } : r);
    emit();
  },
  importIncrement(empId: string, newCtcLpa: number, _effectiveCycle: string) {
    // Prototype: store as override on employees would require importing employees store.
    // We store on extras as a note via prevEmployment fallback isn't right; keep as a no-op stub for UI.
    void empId; void newCtcLpa;
  },
};

// ──────────────────────────────────────────────────────────────────────────────
// Hooks
// ──────────────────────────────────────────────────────────────────────────────

function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); }

export function usePayGroups() { return useSyncExternalStore(subscribe, () => payGroups, () => DEFAULT_GROUPS); }
export function useComponents() { return useSyncExternalStore(subscribe, () => components, () => DEFAULT_COMPONENTS); }
export function useExtras() { return useSyncExternalStore(subscribe, () => extras, () => ({} as Record<string, EmployeeExtra>)); }
export function useExtra(empId: string) {
  return useSyncExternalStore(subscribe, () => extras[empId], () => undefined);
}
export function useLoans() { return useSyncExternalStore(subscribe, () => loans, () => [] as Loan[]); }
export function useMonthlyInputs() { return useSyncExternalStore(subscribe, () => monthlyInputs, () => [] as MonthlyInput[]); }
export function useRuns() { return useSyncExternalStore(subscribe, () => runs, () => [] as PayrollRun[]); }

// ──────────────────────────────────────────────────────────────────────────────
// Form 16 / Annual return helpers
// ──────────────────────────────────────────────────────────────────────────────

export type Form16 = {
  empId: string; empName: string; pan: string; fy: string;
  grossSalary: number; standardDeduction: number; taxableIncome: number;
  taxPayable: number; tdsDeducted: number; balance: number;
  monthly: { cycle: string; gross: number; tds: number }[];
};

export function buildForm16(empId: string, fy: string): Form16 | null {
  const fyStart = `${fy.split("-")[0]}-04`;
  const fyEndY = parseInt(fy.split("-")[1], 10);
  const fyEnd = `${2000 + fyEndY}-03`;
  const slips = runs.flatMap((r) => r.payslips).filter((p) => p.empId === empId && p.cycle >= fyStart && p.cycle <= fyEnd);
  if (slips.length === 0) return null;
  const emp = baseEmployees.find((e) => e.id === empId);
  const ex = extras[empId];
  const grossSalary = slips.reduce((s, p) => s + p.gross, 0);
  const tdsDeducted = slips.reduce((s, p) => s + p.tds, 0);
  const standardDeduction = 50000;
  const taxableIncome = Math.max(0, grossSalary - standardDeduction);
  const taxPayable = computeTax(grossSalary, ex?.taxRegime ?? "new");
  return {
    empId, empName: emp?.n ?? empId, pan: ex?.pan ?? "—", fy,
    grossSalary, standardDeduction, taxableIncome,
    taxPayable, tdsDeducted, balance: tdsDeducted - taxPayable,
    monthly: slips.map((p) => ({ cycle: p.cycle, gross: p.gross, tds: p.tds })),
  };
}

export function exportAnnualReturn(fy: string): string {
  // Simple TSV, ready to paste into Excel.
  const fyStart = `${fy.split("-")[0]}-04`;
  const fyEndY = parseInt(fy.split("-")[1], 10);
  const fyEnd = `${2000 + fyEndY}-03`;
  const rows = [["EmpID", "Name", "PAN", "Cycle", "Gross", "PF_EE", "ESI_EE", "PT", "TDS", "Net"]];
  for (const r of runs) {
    if (r.cycle < fyStart || r.cycle > fyEnd) continue;
    for (const p of r.payslips) {
      const ex = extras[p.empId];
      rows.push([p.empId, p.empName, ex?.pan ?? "", p.cycle, String(p.gross), String(p.pfEE), String(p.esiEE), String(p.pt), String(p.tds), String(p.net)]);
    }
  }
  return rows.map((r) => r.join("\t")).join("\n");
}
