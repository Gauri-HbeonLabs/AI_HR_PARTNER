import { useSyncExternalStore } from "react";

export type EmployeeStatus = "Active" | "Probation" | "On Leave";

export type Employee = {
  n: string;
  id: string;
  role: string;
  dept: string;
  loc: string;
  status: EmployeeStatus;
  email?: string;
  phone?: string;
  joined?: string;
  manager?: string;
  band?: string;
  ctc?: string;
  pf?: string;
  uan?: string;
  esic?: string;
};

export const employees: Employee[] = [
  { n: "Priya Nair", id: "EMP-1002", role: "Chief People Officer", dept: "HR", loc: "Bengaluru", status: "Active", email: "priya.nair@oncloud.in", phone: "+91 98450 11002", joined: "12 Mar 2019", manager: "Aarav Mehta", band: "L7 — Executive", ctc: "₹68.4 LPA", pf: "KN/BNG/00123/0001002", uan: "100456789012", esic: "—" },
  { n: "Vikram Singh", id: "EMP-1024", role: "Production Lead", dept: "Manufacturing", loc: "Pune", status: "Active", email: "vikram.singh@oncloud.in", phone: "+91 98220 11024", joined: "04 Aug 2020", manager: "Rohan Bose", band: "L5 — Senior", ctc: "₹14.2 LPA", pf: "MH/PUN/00456/0001024", uan: "100456789013", esic: "3112457890" },
  { n: "Anjali Reddy", id: "EMP-1031", role: "QA Engineer", dept: "Quality", loc: "Pune", status: "Active", email: "anjali.reddy@oncloud.in", phone: "+91 98220 11031", joined: "21 Jan 2022", manager: "Vikram Singh", band: "L4 — Engineer II", ctc: "₹9.6 LPA", pf: "MH/PUN/00456/0001031", uan: "100456789014", esic: "3112457891" },
  { n: "Rahul Sharma", id: "EMP-0987", role: "Logistics Coord.", dept: "Logistics", loc: "Mumbai", status: "Active", email: "rahul.sharma@oncloud.in", phone: "+91 98201 10987", joined: "09 Nov 2018", manager: "Diya Kapoor", band: "L4", ctc: "₹8.4 LPA", pf: "MH/MUM/00789/0000987", uan: "100456789015", esic: "3112457892" },
  { n: "Mohammed Aslam", id: "EMP-1110", role: "Machine Operator", dept: "Manufacturing", loc: "Pune", status: "Probation", email: "m.aslam@oncloud.in", phone: "+91 98220 11110", joined: "02 Mar 2026", manager: "Rohan Bose", band: "L2 — Associate", ctc: "₹3.2 LPA", pf: "MH/PUN/00456/0001110", uan: "100456789016", esic: "3112457893" },
  { n: "Sneha Iyer", id: "EMP-0915", role: "UX Designer", dept: "Design", loc: "Bengaluru", status: "Active", email: "sneha.iyer@oncloud.in", phone: "+91 98450 10915", joined: "17 Jul 2021", manager: "Meera Shah", band: "L4", ctc: "₹16.8 LPA", pf: "KN/BNG/00123/0000915", uan: "100456789017", esic: "—" },
  { n: "Aarav Mehta", id: "EMP-0742", role: "Lead Engineer", dept: "Engineering", loc: "Hyderabad", status: "Active", email: "aarav.mehta@oncloud.in", phone: "+91 98480 10742", joined: "30 May 2017", manager: "—", band: "L6 — Lead", ctc: "₹42.0 LPA", pf: "TG/HYD/00321/0000742", uan: "100456789018", esic: "—" },
  { n: "Diya Kapoor", id: "EMP-0813", role: "Sales Manager", dept: "Sales", loc: "Delhi", status: "Active", email: "diya.kapoor@oncloud.in", phone: "+91 98110 10813", joined: "14 Feb 2019", manager: "Aarav Mehta", band: "L5", ctc: "₹22.5 LPA", pf: "DL/NDL/00654/0000813", uan: "100456789019", esic: "—" },
  { n: "Rohan Bose", id: "EMP-1077", role: "Production Supervisor", dept: "Manufacturing", loc: "Pune", status: "Active", email: "rohan.bose@oncloud.in", phone: "+91 98220 11077", joined: "11 Sep 2020", manager: "Vikram Singh", band: "L4", ctc: "₹10.8 LPA", pf: "MH/PUN/00456/0001077", uan: "100456789020", esic: "3112457894" },
  { n: "Meera Shah", id: "EMP-0964", role: "Senior Designer", dept: "Design", loc: "Bengaluru", status: "Active", email: "meera.shah@oncloud.in", phone: "+91 98450 10964", joined: "26 Apr 2020", manager: "Sneha Iyer", band: "L5", ctc: "₹19.2 LPA", pf: "KN/BNG/00123/0000964", uan: "100456789021", esic: "—" },
];

// In-memory mutable store with subscribers + localStorage persistence (prototype only).
const STORAGE_KEY = "oncloud:employee-overrides:v1";
const AUDIT_KEY = "oncloud:employee-audit:v1";

type Overrides = Record<string, Partial<Employee>>;

export type AuditEntry = {
  id: string;
  empId: string;
  field: keyof Employee | "*";
  fieldLabel: string;
  oldValue: string;
  newValue: string;
  ts: number; // epoch ms
  actor: string;
  action: "update" | "reset";
};

type AuditMap = Record<string, AuditEntry[]>;

const FIELD_LABELS: Partial<Record<keyof Employee, string>> = {
  email: "Work email",
  phone: "Phone",
  loc: "Work location",
  manager: "Reporting manager",
  band: "Band",
  status: "Employment status",
  role: "Role",
  dept: "Department",
  ctc: "CTC",
  pf: "PF account",
  uan: "UAN",
  esic: "ESIC number",
};

function loadOverrides(): Overrides {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}"); } catch { return {}; }
}
function loadAudit(): AuditMap {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(window.localStorage.getItem(AUDIT_KEY) || "{}"); } catch { return {}; }
}

let overrides: Overrides = loadOverrides();
let auditLog: AuditMap = loadAudit();
const listeners = new Set<() => void>();

let mergedCache = new Map<string, Employee>();
let allCache: Employee[] = [];
let cacheVersion = -1;
let version = 0;

function rebuildCache() {
  mergedCache = new Map();
  allCache = employees.map((base) => {
    const m = { ...base, ...overrides[base.id] };
    mergedCache.set(base.id.toLowerCase(), m);
    return m;
  });
  cacheVersion = version;
}

function ensureCache() {
  if (cacheVersion !== version) rebuildCache();
}

function emit() {
  version++;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
      window.localStorage.setItem(AUDIT_KEY, JSON.stringify(auditLog));
    } catch { /* ignore */ }
  }
  for (const l of listeners) l();
}

function merged(base: Employee): Employee {
  return { ...base, ...overrides[base.id] };
}

export function getEmployee(id: string) {
  ensureCache();
  return mergedCache.get(id.toLowerCase());
}

export function getAllEmployees(): Employee[] {
  ensureCache();
  return allCache;
}

const DEFAULT_ACTOR = "Priya Nair · CPO";

function appendAudit(entries: AuditEntry[]) {
  if (entries.length === 0) return;
  const next: AuditMap = { ...auditLog };
  for (const e of entries) {
    next[e.empId] = [e, ...(next[e.empId] ?? [])];
  }
  auditLog = next;
}

function fmt(v: unknown): string {
  if (v === undefined || v === null || v === "") return "—";
  return String(v);
}

export function updateEmployee(id: string, patch: Partial<Employee>, actor: string = DEFAULT_ACTOR) {
  const before = getEmployee(id);
  overrides = { ...overrides, [id]: { ...overrides[id], ...patch } };
  if (before) {
    const ts = Date.now();
    const entries: AuditEntry[] = [];
    (Object.keys(patch) as (keyof Employee)[]).forEach((k, i) => {
      const oldV = (before as any)[k];
      const newV = (patch as any)[k];
      if (fmt(oldV) === fmt(newV)) return;
      entries.push({
        id: `AU-${ts}-${i}`,
        empId: id,
        field: k,
        fieldLabel: FIELD_LABELS[k] ?? String(k),
        oldValue: fmt(oldV),
        newValue: fmt(newV),
        ts,
        actor,
        action: "update",
      });
    });
    appendAudit(entries);
  }
  emit();
}

export function resetEmployee(id: string, actor: string = DEFAULT_ACTOR) {
  if (!overrides[id]) { return; }
  const ts = Date.now();
  appendAudit([{
    id: `AU-${ts}-r`,
    empId: id,
    field: "*",
    fieldLabel: "All overrides",
    oldValue: "(custom values)",
    newValue: "(original record)",
    ts,
    actor,
    action: "reset",
  }]);
  const next = { ...overrides };
  delete next[id];
  overrides = next;
  emit();
}

// Stable empty array — returning a fresh `[]` each call would break
// useSyncExternalStore (React error #185).
const EMPTY_AUDIT: AuditEntry[] = [];
export function getAudit(id: string): AuditEntry[] {
  return auditLog[id] ?? EMPTY_AUDIT;
}


export function useEmployee(id: string): Employee | undefined {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => getEmployee(id),
    () => employees.find((e) => e.id.toLowerCase() === id.toLowerCase()),
  );
}

export function useAllEmployees(): Employee[] {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    getAllEmployees,
    () => employees,
  );
}

export function useAudit(id: string): AuditEntry[] {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => getAudit(id),
    () => [],
  );
}

