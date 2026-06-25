// ESS HR API — local-only mock implementation backed by `essAuth` and the
// project's existing local stores (employees, payroll, leave). The original
// surface (functions, types) is preserved so call-sites keep working without
// any change. There is no real /api server in this prototype.

import { employees } from "./employees";
import {
  ensureSeedCredentials, resolveEmpFromToken, revokeToken, signIn,
} from "./essAuth";
import {
  type DsrAuditEntry, type DsrEntry, type DsrReviewStatus, type DsrTask,
  getDsrForDate, hasDsrToday, listAuditForEmployees, listDsrHistory,
  listDsrsForEmployees, reviewDsr as reviewDsrInStore, todayKey, upsertDsr,
} from "./dsrStore";
import type { PayrollRun, Payslip as PayrollSlip } from "./payrollStore";


const PAYROLL_RUNS_KEY = "oncloud:payroll-runs:v1";
function readRuns(): PayrollRun[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(window.localStorage.getItem(PAYROLL_RUNS_KEY) || "[]") as PayrollRun[]; } catch { return []; }
}

const TOKEN_KEY = "oncloud:ess:token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(token: string) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(TOKEN_KEY, token); } catch { /* ignore */ }
}
export function clearToken() {
  if (typeof window === "undefined") return;
  const t = getToken();
  if (t) revokeToken(t);
  try { window.localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
}
export function isAuthenticated(): boolean {
  const t = getToken();
  if (!t) return false;
  return !!resolveEmpFromToken(t);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function requireMe() {
  // Make sure seed creds exist so first-run users have something to sign in with.
  if (typeof window !== "undefined") void ensureSeedCredentials();
  const t = getToken();
  const me = resolveEmpFromToken(t);
  if (!me) {
    clearToken();
    throw new ApiError(401, "Session expired. Please sign in again.");
  }
  return me;
}

// Tiny "latency" so React Query loading states still flicker naturally.
const wait = (ms = 120) => new Promise<void>((r) => setTimeout(r, ms));

// ---------- Types ----------
export type Me = {
  id: string;
  name: string;
  role: string;
  initials?: string;
  employeeId: string;
  manager?: string;
  email: string;
  uan?: string;
  pfAccount?: string;
  mobile?: string;
  mobileVerifiedAt?: string;
};

export type LeaveBalance = { name: string; balance: number; used: number; total: number };
export type Payslip = { id: string; period: string; net: string; status: string; url?: string };
export type EmployeeDocument = {
  id: string; name: string; size: string;
  kind: "form16" | "offer" | "pan" | "insurance" | "other"; url?: string;
};
export type AttendancePunch = { day: string; in: string; out: string; hrs: string; note: string };
export type Claim = { id: string; kind: string; amount: string; status: "approved" | "pending" | "rejected" };
export type GeoCoords = { lat: number; lng: number; accuracy?: number };
export type PunchStatus = { punchedIn: boolean; since?: string; location?: GeoCoords };
export type PunchEvent = { id: string; kind: "in" | "out"; at: string; location?: GeoCoords };

// ---------- Local mock state for live punch sessions / claims ----------
const PUNCH_STATUS_KEY = "oncloud:ess:punch-status:v1";
const PUNCH_EVENTS_KEY = "oncloud:ess:punch-events:v1";

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try { return JSON.parse(window.localStorage.getItem(key) || "null") ?? fallback; }
  catch { return fallback; }
}
function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

function getStatus(empId: string): PunchStatus {
  const all = readJson<Record<string, PunchStatus>>(PUNCH_STATUS_KEY, {});
  return all[empId] ?? { punchedIn: false };
}
function setStatus(empId: string, s: PunchStatus) {
  const all = readJson<Record<string, PunchStatus>>(PUNCH_STATUS_KEY, {});
  all[empId] = s; writeJson(PUNCH_STATUS_KEY, all);
}
function getEvents(empId: string): PunchEvent[] {
  const all = readJson<Record<string, PunchEvent[]>>(PUNCH_EVENTS_KEY, {});
  return all[empId] ?? [];
}
function pushEvent(empId: string, ev: PunchEvent) {
  const all = readJson<Record<string, PunchEvent[]>>(PUNCH_EVENTS_KEY, {});
  all[empId] = [ev, ...(all[empId] ?? [])].slice(0, 50);
  writeJson(PUNCH_EVENTS_KEY, all);
}

function deriveInitials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
}

function fmtINR(n: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}

// ---------- Endpoints ----------
export const essApi = {
  login: async (email: string, password: string) => {
    await ensureSeedCredentials();
    await wait(200);
    try {
      const { token } = await signIn(email, password);
      return { token };
    } catch (err) {
      throw new ApiError(401, err instanceof Error ? err.message : "Sign in failed");
    }
  },

  me: async (): Promise<Me> => {
    await wait();
    const e = requireMe();
    return {
      id: e.id,
      name: e.n,
      role: e.role,
      initials: deriveInitials(e.n),
      employeeId: e.id,
      manager: e.manager && e.manager !== "—" ? e.manager : undefined,
      email: e.email ?? "",
      uan: e.uan,
      pfAccount: e.pf,
      mobile: e.phone,
      mobileVerifiedAt: e.phone ? "May 2026" : undefined,
    };
  },

  leaveBalances: async (): Promise<LeaveBalance[]> => {
    await wait();
    requireMe();
    return [
      { name: "Casual Leave", balance: 6, used: 4, total: 10 },
      { name: "Sick Leave", balance: 5, used: 2, total: 7 },
      { name: "Privilege Leave", balance: 12, used: 6, total: 18 },
      { name: "Optional Holiday", balance: 1, used: 1, total: 2 },
    ];
  },

  payslips: async (): Promise<Payslip[]> => {
    await wait();
    const me = requireMe();
    const list: Payslip[] = [];
    for (const r of readRuns()) {
      const slip = r.payslips.find((p: PayrollSlip) => p.empId === me.id);
      if (slip) list.push({
        id: `${r.id}:${slip.empId}`,
        period: r.cycle,
        net: fmtINR(slip.net),
        status: r.status === "locked" ? "Paid" : "Draft",
      });
    }
    if (list.length === 0) {
      // friendly placeholder so the UI has something to show
      list.push({ id: "demo", period: "2026-04", net: "—", status: "No runs yet" });
    }
    return list;
  },

  documents: async (): Promise<EmployeeDocument[]> => {
    await wait();
    requireMe();
    return [
      { id: "doc-1", name: "Form 16 (FY 2024-25).pdf", size: "412 KB", kind: "form16" },
      { id: "doc-2", name: "Offer letter.pdf", size: "185 KB", kind: "offer" },
      { id: "doc-3", name: "PAN card.pdf", size: "92 KB", kind: "pan" },
      { id: "doc-4", name: "Group medical insurance.pdf", size: "256 KB", kind: "insurance" },
    ];
  },

  attendance: async (range: "week" | "month" = "week"): Promise<AttendancePunch[]> => {
    await wait();
    requireMe();
    const days = range === "week" ? 5 : 22;
    const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const out: AttendancePunch[] = [];
    for (let i = 0; i < days; i++) {
      out.push({
        day: labels[i % labels.length] + (range === "month" ? ` ${i + 1}` : ""),
        in: "09:32", out: "18:14", hrs: "8h 42m", note: i % 6 === 4 ? "Half day" : "On-site",
      });
    }
    return out;
  },

  claims: async (): Promise<Claim[]> => {
    await wait();
    requireMe();
    return [
      { id: "C-2031", kind: "Travel · Mumbai client visit", amount: "₹4,820", status: "approved" },
      { id: "C-2042", kind: "Internet reimbursement · Apr", amount: "₹1,200", status: "pending" },
    ];
  },

  punchStatus: async (): Promise<PunchStatus> => {
    await wait(60);
    const e = requireMe();
    return getStatus(e.id);
  },

  punchHistory: async (limit = 10): Promise<PunchEvent[]> => {
    await wait(60);
    const e = requireMe();
    return getEvents(e.id).slice(0, limit);
  },

  punchIn: async (location?: GeoCoords): Promise<PunchStatus> => {
    await wait(120);
    const e = requireMe();
    const at = new Date().toISOString();
    const next: PunchStatus = { punchedIn: true, since: at, location };
    setStatus(e.id, next);
    pushEvent(e.id, { id: `pe_${Date.now()}`, kind: "in", at, location });
    return next;
  },

  punchOut: async (location?: GeoCoords): Promise<PunchStatus> => {
    await wait(120);
    const e = requireMe();
    if (!hasDsrToday(e.id)) {
      throw new ApiError(
        409,
        "Submit today's Daily Status Report before punching out — your attendance is only counted once DSR is filed.",
      );
    }
    const at = new Date().toISOString();
    const next: PunchStatus = { punchedIn: false, location };
    setStatus(e.id, next);
    pushEvent(e.id, { id: `pe_${Date.now()}`, kind: "out", at, location });
    return next;
  },

  // ── Daily Status Report ──
  dsrToday: async (): Promise<DsrEntry | null> => {
    await wait(60);
    const e = requireMe();
    return getDsrForDate(e.id, todayKey());
  },

  dsrHistory: async (limit = 14): Promise<DsrEntry[]> => {
    await wait(60);
    const e = requireMe();
    return listDsrHistory(e.id, limit);
  },

  submitDsr: async (input: { tasks: DsrTask[]; blockers?: string; tomorrow?: string }): Promise<DsrEntry> => {
    await wait(120);
    const e = requireMe();
    try {
      return upsertDsr(e.id, input, e.n);
    } catch (err) {
      throw new ApiError(400, err instanceof Error ? err.message : "Could not submit DSR");
    }
  },

  // ── Manager review ──
  /** List DSRs filed by the employees whose `manager` field equals `managerName`. */
  dsrTeam: async (
    managerName: string,
    opts: { perEmployee?: number } = {},
  ): Promise<{
    reports: Array<DsrEntry & { employeeName: string; employeeRole: string }>;
    team: Array<{ id: string; name: string; role: string }>;
    audit: readonly DsrAuditEntry[];
  }> => {
    await wait(80);
    const team = employees
      .filter((e) => (e.manager ?? "").trim() === managerName.trim())
      .map((e) => ({ id: e.id, name: e.n, role: e.role }));
    const ids = team.map((t) => t.id);
    const reports = listDsrsForEmployees(ids, opts.perEmployee ?? 14).map((r) => {
      const emp = team.find((t) => t.id === r.empId);
      return {
        ...r,
        employeeName: emp?.name ?? r.empId,
        employeeRole: emp?.role ?? "—",
      };
    });
    const audit = listAuditForEmployees(ids, 200);
    return { team, reports, audit };
  },

  reviewDsr: async (
    entryId: string,
    decision: Exclude<DsrReviewStatus, "pending">,
    reviewer: string,
    note?: string,
  ): Promise<DsrEntry> => {
    await wait(120);
    try {
      return reviewDsrInStore(entryId, decision, reviewer, note);
    } catch (err) {
      throw new ApiError(404, err instanceof Error ? err.message : "Could not review DSR");
    }
  },
};

export type { DsrAuditEntry, DsrEntry, DsrReviewStatus, DsrTask } from "./dsrStore";


/** Request browser geolocation. Resolves with coords, or `undefined` if unavailable / denied. */
export function requestGeo(timeoutMs = 5000): Promise<GeoCoords | undefined> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = (v: GeoCoords | undefined) => { if (!settled) { settled = true; resolve(v); } };
    navigator.geolocation.getCurrentPosition(
      (pos) => done({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      () => done(undefined),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
    );
    setTimeout(() => done(undefined), timeoutMs + 500);
  });
}

// Make sure the demo logins exist as soon as this module is imported.
if (typeof window !== "undefined") void ensureSeedCredentials();

// Re-export for convenience.
export { employees };
