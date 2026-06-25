// Leave Management System — local prototype store.
// Persists to localStorage and notifies React via useSyncExternalStore.

import { useSyncExternalStore } from "react";
import { employees, type Employee } from "./employees";

// ---------------- Types ----------------

export type LeaveType = {
  code: string;          // e.g. "EL"
  name: string;          // "Earned Leave"
  paid: boolean;
  color: string;         // tailwind gradient classes "from-x to-y"
  unit: "day" | "hour";  // permission is hours
};

export type LeaveRule = {
  typeCode: string;
  minNoticeDays: number;        // notice required before from-date
  maxConsecutive: number;       // 0 = unlimited
  requiresDocAfterDays: number; // 0 = never
  allowHalfDay: boolean;
  carryForwardCap: number;      // days into next year
  autoApproveUnderDays: number; // 0 = never
  applicableBands: string[];    // [] = all
  lapsePolicy: "none" | "year-end" | "rolling-12m";
  notes?: string;
};

export type RequestKind = "leave" | "on_duty" | "permission";
export type RequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "withdrawn";

export type Approval = {
  step: "manager" | "skip-level" | "hr";
  approver: string;          // employee name
  decision: "approved" | "rejected" | "pending";
  at?: number;
  comment?: string;
};

export type EmailEntry = {
  id: string;
  ts: number;
  to: string[];              // primary recipients (names)
  cc: string[];              // CC (always includes HR for approvals/rejections/cancellations)
  subject: string;
  body: string;
  requestId?: string;
  kind: "submission" | "approval" | "rejection" | "cancellation" | "withdrawal";
};

export type LeaveRequest = {
  id: string;
  employeeId: string;        // employee.id (EMP-xxxx)
  employeeName: string;
  kind: RequestKind;
  typeCode: string;          // for leave / permission
  from: string;              // YYYY-MM-DD
  to: string;                // YYYY-MM-DD
  fromTime?: string;         // HH:mm — for permission
  toTime?: string;
  unitCount: number;         // days for leave/OD, hours for permission
  reason: string;
  status: RequestStatus;
  approvals: Approval[];
  createdAt: number;
  decidedAt?: number;
  cancelReason?: string;
};

export type Balance = {
  employeeId: string;
  typeCode: string;
  entitlement: number;
  used: number;
};

export type BiometricPunch = {
  id: string;
  employeeId: string;
  date: string;              // YYYY-MM-DD
  inAt?: string;             // HH:mm
  outAt?: string;
  source: "biometric" | "access-control" | "manual";
};

// ---------------- Seed data ----------------

const SEED_TYPES: LeaveType[] = [
  { code: "EL", name: "Earned Leave",   paid: true,  color: "from-ai to-accent",         unit: "day" },
  { code: "SL", name: "Sick Leave",     paid: true,  color: "from-accent to-success",    unit: "day" },
  { code: "CL", name: "Casual Leave",   paid: true,  color: "from-warning to-destructive", unit: "day" },
  { code: "CO", name: "Comp Off",       paid: true,  color: "from-success to-ai",        unit: "day" },
  { code: "ML", name: "Maternity",      paid: true,  color: "from-ai to-success",        unit: "day" },
  { code: "LOP", name: "Loss of Pay",   paid: false, color: "from-destructive to-warning", unit: "day" },
  { code: "PR", name: "Permission",     paid: true,  color: "from-accent to-ai",         unit: "hour" },
];

const SEED_RULES: LeaveRule[] = [
  { typeCode: "EL",  minNoticeDays: 7, maxConsecutive: 15, requiresDocAfterDays: 0, allowHalfDay: true, carryForwardCap: 30, autoApproveUnderDays: 0, applicableBands: [], lapsePolicy: "year-end" },
  { typeCode: "SL",  minNoticeDays: 0, maxConsecutive: 7,  requiresDocAfterDays: 3, allowHalfDay: true, carryForwardCap: 0,  autoApproveUnderDays: 1, applicableBands: [], lapsePolicy: "year-end", notes: "Doc required for >3 days" },
  { typeCode: "CL",  minNoticeDays: 1, maxConsecutive: 3,  requiresDocAfterDays: 0, allowHalfDay: true, carryForwardCap: 0,  autoApproveUnderDays: 0, applicableBands: [], lapsePolicy: "year-end" },
  { typeCode: "CO",  minNoticeDays: 2, maxConsecutive: 5,  requiresDocAfterDays: 0, allowHalfDay: false, carryForwardCap: 0, autoApproveUnderDays: 0, applicableBands: [], lapsePolicy: "rolling-12m" },
  { typeCode: "ML",  minNoticeDays: 30, maxConsecutive: 182, requiresDocAfterDays: 0, allowHalfDay: false, carryForwardCap: 0, autoApproveUnderDays: 0, applicableBands: [], lapsePolicy: "none", notes: "Maternity Benefit Act compliant" },
  { typeCode: "LOP", minNoticeDays: 3, maxConsecutive: 30, requiresDocAfterDays: 0, allowHalfDay: false, carryForwardCap: 0, autoApproveUnderDays: 0, applicableBands: [], lapsePolicy: "none" },
  { typeCode: "PR",  minNoticeDays: 0, maxConsecutive: 0,  requiresDocAfterDays: 0, allowHalfDay: false, carryForwardCap: 0, autoApproveUnderDays: 2, applicableBands: [], lapsePolicy: "rolling-12m", notes: "Up to 2 hrs/day, 8 hrs/month" },
];

const DEFAULT_ENTITLEMENTS: Record<string, number> = {
  EL: 21, SL: 12, CL: 7, CO: 4, ML: 0, LOP: 0, PR: 8,
};

function seedRequests(): LeaveRequest[] {
  const now = Date.now();
  return [
    {
      id: "REQ-1001",
      employeeId: "EMP-1031",
      employeeName: "Anjali Reddy",
      kind: "leave", typeCode: "EL",
      from: "2026-05-12", to: "2026-05-16",
      unitCount: 5,
      reason: "Family wedding",
      status: "pending",
      approvals: [{ step: "manager", approver: "Vikram Singh", decision: "pending" }],
      createdAt: now - 86400000 * 2,
    },
    {
      id: "REQ-1002",
      employeeId: "EMP-1110",
      employeeName: "Mohammed Aslam",
      kind: "leave", typeCode: "SL",
      from: "2026-05-08", to: "2026-05-09",
      unitCount: 2,
      reason: "Fever — medical certificate attached",
      status: "approved",
      approvals: [{ step: "manager", approver: "Rohan Bose", decision: "approved", at: now - 86400000 }],
      createdAt: now - 86400000 * 3,
      decidedAt: now - 86400000,
    },
    {
      id: "REQ-1003",
      employeeId: "EMP-0915",
      employeeName: "Sneha Iyer",
      kind: "permission", typeCode: "PR",
      from: "2026-05-10", to: "2026-05-10",
      fromTime: "14:00", toTime: "16:00",
      unitCount: 2,
      reason: "Bank visit",
      status: "pending",
      approvals: [{ step: "manager", approver: "Meera Shah", decision: "pending" }],
      createdAt: now - 3600_000 * 5,
    },
    {
      id: "REQ-1004",
      employeeId: "EMP-0987",
      employeeName: "Rahul Sharma",
      kind: "on_duty", typeCode: "OD",
      from: "2026-05-04", to: "2026-05-04",
      unitCount: 1,
      reason: "Client visit — Mumbai port",
      status: "approved",
      approvals: [{ step: "manager", approver: "Diya Kapoor", decision: "approved", at: now - 86400000 * 4 }],
      createdAt: now - 86400000 * 5,
      decidedAt: now - 86400000 * 4,
    },
  ];
}

function seedBalances(): Balance[] {
  const out: Balance[] = [];
  for (const e of employees) {
    for (const t of SEED_TYPES) {
      out.push({
        employeeId: e.id,
        typeCode: t.code,
        entitlement: DEFAULT_ENTITLEMENTS[t.code] ?? 0,
        used: 0,
      });
    }
  }
  // Apply approved seed usage
  for (const r of seedRequests()) {
    if (r.status === "approved" && r.kind !== "on_duty") {
      const b = out.find((x) => x.employeeId === r.employeeId && x.typeCode === r.typeCode);
      if (b) b.used += r.unitCount;
    }
  }
  return out;
}

function seedPunches(): BiometricPunch[] {
  return [
    { id: "P-1", employeeId: "EMP-1031", date: "2026-05-07", inAt: "09:12", outAt: "18:35", source: "biometric" },
    { id: "P-2", employeeId: "EMP-1110", date: "2026-05-07", inAt: "08:55", outAt: "17:48", source: "access-control" },
    { id: "P-3", employeeId: "EMP-0915", date: "2026-05-07", inAt: "09:30", outAt: "19:01", source: "biometric" },
  ];
}

// ---------------- Persistence ----------------

const KEY = "oncloud:lms:v1";

type Snapshot = {
  types: LeaveType[];
  rules: LeaveRule[];
  requests: LeaveRequest[];
  balances: Balance[];
  punches: BiometricPunch[];
  emailLog: EmailEntry[];
};

function load(): Snapshot {
  if (typeof window === "undefined") return fresh();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return fresh();
    return { ...fresh(), ...JSON.parse(raw) };
  } catch {
    return fresh();
  }
}

function fresh(): Snapshot {
  return {
    types: SEED_TYPES,
    rules: SEED_RULES,
    requests: seedRequests(),
    balances: seedBalances(),
    punches: seedPunches(),
    emailLog: [],
  };
}

let state: Snapshot = load();
const listeners = new Set<() => void>();

function persist() {
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }
}

function emit() {
  persist();
  storeVersion++;
  for (const l of listeners) l();
}
// Version bumps on every emit so memoized snapshots can detect changes.
let storeVersion = 0;


function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

// ---------------- Org-chart approval routing ----------------

const HR_NAME = "Priya Nair"; // CPO from employees.ts

function findByName(name: string): Employee | undefined {
  return employees.find((e) => e.n === name);
}

export function approverChain(employeeId: string): { manager?: string; skipLevel?: string; hr: string } {
  const emp = employees.find((e) => e.id === employeeId);
  const manager = emp?.manager && emp.manager !== "—" ? emp.manager : undefined;
  const mgrEmp = manager ? findByName(manager) : undefined;
  const skipLevel = mgrEmp?.manager && mgrEmp.manager !== "—" ? mgrEmp.manager : undefined;
  return { manager, skipLevel, hr: HR_NAME };
}

// ---------------- Helpers ----------------

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function daysBetween(from: string, to: string): number {
  const a = new Date(from + "T00:00:00").getTime();
  const b = new Date(to + "T00:00:00").getTime();
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

function logEmail(e: Omit<EmailEntry, "id" | "ts">) {
  state = { ...state, emailLog: [{ id: uid("EM"), ts: Date.now(), ...e }, ...state.emailLog].slice(0, 200) };
}

// ---------------- Selectors / hooks ----------------

export function useLeaveTypes() {
  return useSyncExternalStore(subscribe, () => state.types, () => SEED_TYPES);
}

export function useLeaveRules() {
  return useSyncExternalStore(subscribe, () => state.rules, () => SEED_RULES);
}

export function useRequests() {
  return useSyncExternalStore(subscribe, () => state.requests, () => []);
}

// Per-employee balance snapshots are cached and only re-filtered after an
// emit() so useSyncExternalStore sees a stable reference (React #185 guard).
const balancesCache = new Map<string, { v: number; value: Balance[] }>();
export function useBalances(employeeId?: string) {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!employeeId) return state.balances;
      const hit = balancesCache.get(employeeId);
      if (hit && hit.v === storeVersion) return hit.value;
      const value = state.balances.filter((b) => b.employeeId === employeeId);
      balancesCache.set(employeeId, { v: storeVersion, value });
      return value;
    },
    () => [],
  );
}


export function usePunches() {
  return useSyncExternalStore(subscribe, () => state.punches, () => []);
}

export function useEmailLog() {
  return useSyncExternalStore(subscribe, () => state.emailLog, () => []);
}

export function getBalance(employeeId: string, typeCode: string) {
  return state.balances.find((b) => b.employeeId === employeeId && b.typeCode === typeCode);
}

// ---------------- Mutations ----------------

export function upsertLeaveType(t: LeaveType) {
  const exists = state.types.some((x) => x.code === t.code);
  state = {
    ...state,
    types: exists ? state.types.map((x) => x.code === t.code ? t : x) : [...state.types, t],
  };
  // Ensure rule and balances exist
  if (!state.rules.some((r) => r.typeCode === t.code)) {
    state.rules = [...state.rules, {
      typeCode: t.code, minNoticeDays: 1, maxConsecutive: 0, requiresDocAfterDays: 0,
      allowHalfDay: true, carryForwardCap: 0, autoApproveUnderDays: 0,
      applicableBands: [], lapsePolicy: "year-end",
    }];
  }
  for (const e of employees) {
    if (!state.balances.some((b) => b.employeeId === e.id && b.typeCode === t.code)) {
      state.balances = [...state.balances, { employeeId: e.id, typeCode: t.code, entitlement: 0, used: 0 }];
    }
  }
  emit();
}

export function deleteLeaveType(code: string) {
  state = {
    ...state,
    types: state.types.filter((t) => t.code !== code),
    rules: state.rules.filter((r) => r.typeCode !== code),
    balances: state.balances.filter((b) => b.typeCode !== code),
  };
  emit();
}

export function updateRule(rule: LeaveRule) {
  state = {
    ...state,
    rules: state.rules.map((r) => r.typeCode === rule.typeCode ? rule : r),
  };
  emit();
}

export function setEntitlement(employeeId: string, typeCode: string, entitlement: number) {
  state = {
    ...state,
    balances: state.balances.map((b) =>
      b.employeeId === employeeId && b.typeCode === typeCode
        ? { ...b, entitlement }
        : b),
  };
  emit();
}

// Validate a request against its rule. Returns warning messages (empty = OK).
export function validateRequest(input: {
  employeeId: string;
  kind: RequestKind;
  typeCode: string;
  from: string;
  to: string;
  unitCount: number;
}): string[] {
  const warnings: string[] = [];
  if (input.kind === "leave") {
    const rule = state.rules.find((r) => r.typeCode === input.typeCode);
    const bal = getBalance(input.employeeId, input.typeCode);
    if (rule) {
      const noticeMs = (new Date(input.from).getTime() - Date.now());
      const noticeDays = Math.floor(noticeMs / 86400000);
      if (noticeDays < rule.minNoticeDays) warnings.push(`Requires ${rule.minNoticeDays} day(s) notice (you gave ${Math.max(0, noticeDays)}).`);
      if (rule.maxConsecutive > 0 && input.unitCount > rule.maxConsecutive) warnings.push(`Exceeds max consecutive ${rule.maxConsecutive} day(s).`);
      if (rule.requiresDocAfterDays > 0 && input.unitCount > rule.requiresDocAfterDays) warnings.push(`Medical/document required for >${rule.requiresDocAfterDays} day(s).`);
    }
    if (bal && (bal.entitlement - bal.used) < input.unitCount) {
      warnings.push(`Insufficient balance — available ${bal.entitlement - bal.used}, requested ${input.unitCount}.`);
    }
  }
  return warnings;
}

export function submitRequest(input: {
  employeeId: string;
  employeeName: string;
  kind: RequestKind;
  typeCode: string;
  from: string;
  to: string;
  fromTime?: string;
  toTime?: string;
  unitCount?: number;
  reason: string;
}): LeaveRequest {
  const unit = input.kind === "permission"
    ? Math.max(0.25, input.unitCount ?? hoursBetween(input.fromTime, input.toTime))
    : Math.max(0.5, input.unitCount ?? daysBetween(input.from, input.to));

  const chain = approverChain(input.employeeId);
  const approvals: Approval[] = [];
  if (chain.manager) approvals.push({ step: "manager", approver: chain.manager, decision: "pending" });
  // For leave > 5 days, also require skip-level
  if (input.kind === "leave" && unit > 5 && chain.skipLevel) {
    approvals.push({ step: "skip-level", approver: chain.skipLevel, decision: "pending" });
  }
  // HR sign-off for Maternity / LOP / Comp Off
  if (input.kind === "leave" && ["ML", "LOP", "CO"].includes(input.typeCode)) {
    approvals.push({ step: "hr", approver: chain.hr, decision: "pending" });
  }

  const req: LeaveRequest = {
    id: uid("REQ"),
    employeeId: input.employeeId,
    employeeName: input.employeeName,
    kind: input.kind,
    typeCode: input.typeCode,
    from: input.from,
    to: input.to,
    fromTime: input.fromTime,
    toTime: input.toTime,
    unitCount: unit,
    reason: input.reason,
    status: "pending",
    approvals: approvals.length ? approvals : [{ step: "hr", approver: chain.hr, decision: "pending" }],
    createdAt: Date.now(),
  };

  state = { ...state, requests: [req, ...state.requests] };

  const kindLabel = input.kind === "on_duty" ? "On-duty" : input.kind === "permission" ? "Permission" : "Leave";
  logEmail({
    to: req.approvals.map((a) => a.approver),
    cc: [chain.hr],
    subject: `${kindLabel} request from ${input.employeeName} — pending approval`,
    body: `${input.employeeName} has requested ${kindLabel.toLowerCase()} (${input.typeCode}) from ${input.from} to ${input.to}.\nReason: ${input.reason}\nApproval chain: ${req.approvals.map(a => `${a.step}: ${a.approver}`).join(" → ")}`,
    requestId: req.id,
    kind: "submission",
  });

  // Auto-approve under threshold
  if (input.kind === "leave") {
    const rule = state.rules.find((r) => r.typeCode === input.typeCode);
    if (rule && rule.autoApproveUnderDays > 0 && unit <= rule.autoApproveUnderDays) {
      emit();
      approve(req.id, "system", `Auto-approved (under ${rule.autoApproveUnderDays} day rule).`);
      return state.requests.find((r) => r.id === req.id)!;
    }
  }

  emit();
  return req;
}

function hoursBetween(from?: string, to?: string): number {
  if (!from || !to) return 1;
  const [fh, fm] = from.split(":").map(Number);
  const [th, tm] = to.split(":").map(Number);
  const mins = (th * 60 + tm) - (fh * 60 + fm);
  return Math.max(0.25, Math.round((mins / 60) * 4) / 4);
}

function recomputeStatus(r: LeaveRequest): LeaveRequest {
  if (r.approvals.some((a) => a.decision === "rejected")) return { ...r, status: "rejected", decidedAt: Date.now() };
  if (r.approvals.every((a) => a.decision === "approved")) return { ...r, status: "approved", decidedAt: Date.now() };
  return r;
}

export function approve(requestId: string, approverName: string, comment?: string) {
  let updated: LeaveRequest | undefined;
  state = {
    ...state,
    requests: state.requests.map((r) => {
      if (r.id !== requestId) return r;
      const approvals = r.approvals.map((a) =>
        a.decision === "pending" && (a.approver === approverName || approverName === "system")
          ? { ...a, decision: "approved" as const, at: Date.now(), comment }
          : a);
      const next = recomputeStatus({ ...r, approvals });
      updated = next;
      return next;
    }),
  };
  if (!updated) { emit(); return; }

  const chain = approverChain(updated.employeeId);
  // If fully approved and it's a leave that consumes balance, deduct.
  if (updated.status === "approved" && updated.kind === "leave") {
    state = {
      ...state,
      balances: state.balances.map((b) =>
        b.employeeId === updated!.employeeId && b.typeCode === updated!.typeCode
          ? { ...b, used: b.used + updated!.unitCount }
          : b),
    };
    logEmail({
      to: [updated.employeeName],
      cc: [chain.hr],
      subject: `Your ${updated.typeCode} leave is approved (${updated.from} → ${updated.to})`,
      body: `Hi ${updated.employeeName},\n\nYour leave request ${updated.id} has been approved.\nRemaining balance updated.\n${comment ? `Note: ${comment}` : ""}`,
      requestId: updated.id,
      kind: "approval",
    });
  } else if (updated.status === "approved") {
    logEmail({
      to: [updated.employeeName],
      cc: [chain.hr],
      subject: `Your ${updated.kind === "on_duty" ? "on-duty" : "permission"} request is approved`,
      body: `Hi ${updated.employeeName},\n\nYour ${updated.kind} request ${updated.id} (${updated.from}${updated.fromTime ? " " + updated.fromTime : ""} → ${updated.to}${updated.toTime ? " " + updated.toTime : ""}) has been approved.`,
      requestId: updated.id,
      kind: "approval",
    });
  } else {
    // Partial — notify next approver in chain
    const nextApprover = updated.approvals.find((a) => a.decision === "pending");
    if (nextApprover) {
      logEmail({
        to: [nextApprover.approver],
        cc: [chain.hr],
        subject: `Action required: ${updated.employeeName}'s ${updated.kind} request`,
        body: `Previous approver signed off. Awaiting your ${nextApprover.step} approval for request ${updated.id}.`,
        requestId: updated.id,
        kind: "submission",
      });
    }
  }

  emit();
}

export function reject(requestId: string, approverName: string, reason: string) {
  let updated: LeaveRequest | undefined;
  state = {
    ...state,
    requests: state.requests.map((r) => {
      if (r.id !== requestId) return r;
      const approvals = r.approvals.map((a) =>
        a.decision === "pending" && (a.approver === approverName || approverName === "system")
          ? { ...a, decision: "rejected" as const, at: Date.now(), comment: reason }
          : a);
      const next = recomputeStatus({ ...r, approvals });
      updated = next;
      return next;
    }),
  };
  if (!updated) { emit(); return; }
  const chain = approverChain(updated.employeeId);
  logEmail({
    to: [updated.employeeName],
    cc: [chain.hr],
    subject: `Your ${updated.kind} request was rejected`,
    body: `Hi ${updated.employeeName},\n\nYour request ${updated.id} has been rejected by ${approverName}.\nReason: ${reason}`,
    requestId: updated.id,
    kind: "rejection",
  });
  emit();
}

// Cancel before approval (employee-initiated withdrawal)
export function withdrawRequest(requestId: string, reason: string) {
  let updated: LeaveRequest | undefined;
  state = {
    ...state,
    requests: state.requests.map((r) => {
      if (r.id !== requestId || r.status !== "pending") return r;
      updated = { ...r, status: "withdrawn", cancelReason: reason, decidedAt: Date.now() };
      return updated;
    }),
  };
  if (!updated) { emit(); return; }
  const chain = approverChain(updated.employeeId);
  logEmail({
    to: updated.approvals.map((a) => a.approver),
    cc: [chain.hr],
    subject: `${updated.employeeName} withdrew their ${updated.kind} request`,
    body: `Request ${updated.id} (${updated.from} → ${updated.to}) has been withdrawn.\nReason: ${reason}`,
    requestId: updated.id,
    kind: "withdrawal",
  });
  emit();
}

// Cancel after approval (restores balance for leave)
export function cancelApproved(requestId: string, reason: string) {
  let updated: LeaveRequest | undefined;
  state = {
    ...state,
    requests: state.requests.map((r) => {
      if (r.id !== requestId || r.status !== "approved") return r;
      updated = { ...r, status: "cancelled", cancelReason: reason, decidedAt: Date.now() };
      return updated;
    }),
  };
  if (!updated) { emit(); return; }
  if (updated.kind === "leave") {
    state = {
      ...state,
      balances: state.balances.map((b) =>
        b.employeeId === updated!.employeeId && b.typeCode === updated!.typeCode
          ? { ...b, used: Math.max(0, b.used - updated!.unitCount) }
          : b),
    };
  }
  const chain = approverChain(updated.employeeId);
  logEmail({
    to: [updated.employeeName, ...updated.approvals.map((a) => a.approver)],
    cc: [chain.hr],
    subject: `Approved ${updated.kind} cancelled — ${updated.employeeName}`,
    body: `Request ${updated.id} (${updated.from} → ${updated.to}) was cancelled after approval.\nReason: ${reason}\nLeave balance has been restored.`,
    requestId: updated.id,
    kind: "cancellation",
  });
  emit();
}

// ---------------- Biometric ----------------

export function importPunches(rows: Omit<BiometricPunch, "id">[]) {
  const newPunches = rows.map((r) => ({ id: uid("P"), ...r }));
  state = { ...state, punches: [...newPunches, ...state.punches].slice(0, 1000) };
  emit();
  return newPunches.length;
}

export function clearPunches() {
  state = { ...state, punches: [] };
  emit();
}

export function reconcilePunch(p: BiometricPunch): "present" | "approved-leave" | "approved-od" | "approved-permission" | "absent" {
  const matches = state.requests.filter((r) =>
    r.employeeId === p.employeeId &&
    r.status === "approved" &&
    p.date >= r.from && p.date <= r.to,
  );
  if (matches.some((m) => m.kind === "leave")) return "approved-leave";
  if (matches.some((m) => m.kind === "on_duty")) return "approved-od";
  if (matches.some((m) => m.kind === "permission")) return "approved-permission";
  if (p.inAt) return "present";
  return "absent";
}

export function parseCsvPunches(csv: string): Omit<BiometricPunch, "id">[] {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const headerCells = lines[0].toLowerCase().split(",").map((c) => c.trim());
  const isHeader = headerCells.includes("employeeid") || headerCells.includes("employee_id") || headerCells.includes("date");
  const dataLines = isHeader ? lines.slice(1) : lines;
  const rows: Omit<BiometricPunch, "id">[] = [];
  for (const line of dataLines) {
    const cells = line.split(",").map((c) => c.trim());
    if (cells.length < 2) continue;
    const [employeeId, date, inAt, outAt, source] = cells;
    if (!employeeId || !date) continue;
    rows.push({
      employeeId,
      date,
      inAt: inAt || undefined,
      outAt: outAt || undefined,
      source: (source as BiometricPunch["source"]) || "biometric",
    });
  }
  return rows;
}

// ---------------- Misc helpers ----------------

export function resetAllLeaveData() {
  state = fresh();
  emit();
}

export function getTypeName(code: string): string {
  return state.types.find((t) => t.code === code)?.name ?? code;
}
