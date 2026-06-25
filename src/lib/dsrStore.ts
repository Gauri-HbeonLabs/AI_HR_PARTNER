// Daily Status Report (DSR) — local-only prototype store.
// Each employee can submit one DSR per calendar day. Attendance for the day
// is only "counted" (status: Present) once that day's DSR is submitted.
// Supervisors can review submitted DSRs and mark them as approved / rejected.

const DSR_KEY = "oncloud:ess:dsr:v1";
// Append-only audit ledger. Maps audit entry id -> stable fingerprint of the
// original entry. Used by the data layer to reject any write that attempts to
// edit or delete a previously persisted audit entry.
const DSR_AUDIT_LEDGER_KEY = "oncloud:ess:dsr-audit-ledger:v1";

export class DsrAuditImmutabilityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DsrAuditImmutabilityError";
  }
}

function fingerprintAudit(a: DsrAuditEntry): string {
  // Stable, order-independent serialization of the immutable fields.
  return JSON.stringify([
    a.id, a.dsrId, a.empId, a.action, a.actor, a.at,
    a.note ?? null, a.previousStatus ?? null,
  ]);
}

function readLedger(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(window.localStorage.getItem(DSR_AUDIT_LEDGER_KEY) || "{}"); }
  catch { return {}; }
}
function writeLedger(v: Record<string, string>) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(DSR_AUDIT_LEDGER_KEY, JSON.stringify(v)); } catch { /* ignore */ }
}

/**
 * Verify that `nextAudit` is a strict append-only extension of what was
 * previously persisted for this DSR. Throws DsrAuditImmutabilityError if any
 * prior entry was edited or removed. Returns the ledger updates to commit
 * once the surrounding write has succeeded.
 */
function assertAppendOnly(
  dsrId: string,
  prevAudit: readonly DsrAuditEntry[] | undefined,
  nextAudit: readonly DsrAuditEntry[],
): Record<string, string> {
  const ledger = readLedger();

  // Every previously persisted audit id for this dsr MUST appear unchanged in
  // the next audit array. Detect both deletions and content edits.
  const nextById = new Map(nextAudit.map((a) => [a.id, a]));
  for (const [auditId, fp] of Object.entries(ledger)) {
    const [ledgerDsrId] = auditId.split("::");
    if (ledgerDsrId !== dsrId) continue;
    const found = nextById.get(auditId.split("::")[1]);
    if (!found) {
      throw new DsrAuditImmutabilityError(
        `Refusing to drop existing audit entry ${auditId} for DSR ${dsrId}.`,
      );
    }
    if (fingerprintAudit(found) !== fp) {
      throw new DsrAuditImmutabilityError(
        `Refusing to modify existing audit entry ${found.id} for DSR ${dsrId}.`,
      );
    }
  }
  // Defence-in-depth: nextAudit must also be a superset of prevAudit in memory.
  for (const prior of prevAudit ?? []) {
    const found = nextById.get(prior.id);
    if (!found || fingerprintAudit(found) !== fingerprintAudit(prior)) {
      throw new DsrAuditImmutabilityError(
        `Audit entry ${prior.id} was modified or removed during write.`,
      );
    }
  }
  // Compute ledger additions for any brand-new audit entries.
  const additions: Record<string, string> = {};
  for (const a of nextAudit) {
    const key = `${dsrId}::${a.id}`;
    if (!(key in ledger)) additions[key] = fingerprintAudit(a);
  }
  return additions;
}

function commitLedger(additions: Record<string, string>) {
  if (Object.keys(additions).length === 0) return;
  const ledger = readLedger();
  writeLedger({ ...ledger, ...additions });
}

export type DsrTask = { title: string; hours: number };

export type DsrReviewStatus = "pending" | "approved" | "rejected";

export type DsrAuditEntry = Readonly<{
  id: string;                  // unique audit id
  dsrId: string;               // DsrEntry.id
  empId: string;
  action: "submitted" | "resubmitted" | "approved" | "rejected";
  actor: string;               // display name of the actor
  at: string;                  // ISO timestamp
  note?: string;
  previousStatus?: DsrReviewStatus;
}>;

export type DsrEntry = Readonly<{
  id: string;          // `${empId}:${date}`
  empId: string;
  date: string;        // YYYY-MM-DD (local)
  tasks: DsrTask[];
  totalHours: number;
  blockers?: string;
  tomorrow?: string;
  submittedAt: string; // ISO
  status: DsrReviewStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  audit: readonly DsrAuditEntry[]; // append-only timeline of review activity
}>;

function todayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function readAll(): Record<string, DsrEntry[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(DSR_KEY) || "{}") as Record<string, DsrEntry[]>;
    const ledger = readLedger();
    // Back-fill status/audit on legacy entries and seal audit trails. Also
    // verify every persisted audit entry still matches the ledger fingerprint;
    // a mismatch means storage was tampered with out-of-band and is reverted.
    for (const empId of Object.keys(raw)) {
      raw[empId] = raw[empId].map((e) => {
        const audit = (Array.isArray(e.audit) ? e.audit : []).filter((a) => {
          const key = `${e.id}::${a.id}`;
          const fp = ledger[key];
          // Unknown entries are accepted (newly created this session); known
          // entries must match their original fingerprint to be trusted.
          return fp === undefined || fp === fingerprintAudit(a);
        });
        return {
          ...e,
          status: e.status ?? "pending",
          audit: sealAudit(audit),
        };
      });
    }
    return raw;
  } catch { return {}; }
}
function writeAll(v: Record<string, DsrEntry[]>) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(DSR_KEY, JSON.stringify(v)); } catch { /* ignore */ }
}

function makeAuditId(): string {
  return `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Deep-freeze an audit array and every entry so it cannot be mutated at runtime. */
function sealAudit(audit: readonly DsrAuditEntry[]): readonly DsrAuditEntry[] {
  if (typeof window === "undefined") return audit;
  for (const a of audit) Object.freeze(a);
  return Object.freeze([...audit]);
}

export function getDsrForDate(empId: string, date = todayKey()): DsrEntry | null {
  const all = readAll();
  return (all[empId] ?? []).find((e) => e.date === date) ?? null;
}

export function listDsrHistory(empId: string, limit = 30): DsrEntry[] {
  const all = readAll();
  return [...(all[empId] ?? [])]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

export function upsertDsr(
  empId: string,
  input: { tasks: DsrTask[]; blockers?: string; tomorrow?: string },
  actor?: string,
): DsrEntry {
  const date = todayKey();
  const tasks = input.tasks
    .map((t) => ({ title: t.title.trim(), hours: Math.max(0, Number(t.hours) || 0) }))
    .filter((t) => t.title.length > 0);
  if (tasks.length === 0) {
    throw new Error("Add at least one task before submitting your DSR.");
  }
  const totalHours = Math.round(tasks.reduce((s, t) => s + t.hours, 0) * 100) / 100;
  const all = readAll();
  const existing = all[empId] ?? [];
  const prior = existing.find((e) => e.date === date);
  const now = new Date().toISOString();
  const dsrId = `${empId}:${date}`;
  const audit: readonly DsrAuditEntry[] = sealAudit([
    ...(prior?.audit ?? []),
    {
      id: makeAuditId(),
      dsrId,
      empId,
      action: prior ? "resubmitted" : "submitted",
      actor: actor ?? empId,
      at: now,
      previousStatus: prior?.status,
    },
  ]);
  const entry: DsrEntry = Object.freeze({
    id: dsrId,
    empId,
    date,
    tasks,
    totalHours,
    blockers: input.blockers?.trim() || undefined,
    tomorrow: input.tomorrow?.trim() || undefined,
    submittedAt: now,
    // Editing a DSR clears any prior review so the manager re-approves the new content.
    status: "pending",
    audit,
  });
  const next = [entry, ...existing.filter((e) => e.date !== date)];
  all[empId] = next.slice(0, 365);
  const ledgerAdditions = assertAppendOnly(dsrId, prior?.audit, audit);
  writeAll(all);
  commitLedger(ledgerAdditions);
  return entry;
}

export function hasDsrToday(empId: string): boolean {
  return !!getDsrForDate(empId, todayKey());
}

/** Return the most recent DSRs across a list of employee IDs (newest first). */
export function listDsrsForEmployees(empIds: string[], perEmployee = 14): DsrEntry[] {
  const all = readAll();
  const out: DsrEntry[] = [];
  for (const id of empIds) {
    for (const e of (all[id] ?? []).slice(0, perEmployee)) out.push(e);
  }
  return out.sort((a, b) => (b.date + b.submittedAt).localeCompare(a.date + a.submittedAt));
}

export function reviewDsr(
  entryId: string,
  decision: Exclude<DsrReviewStatus, "pending">,
  reviewer: string,
  note?: string,
): DsrEntry {
  const all = readAll();
  for (const empId of Object.keys(all)) {
    const list = all[empId];
    const idx = list.findIndex((e) => e.id === entryId);
    if (idx === -1) continue;
    const current = list[idx];
    const now = new Date().toISOString();
    const trimmedNote = note?.trim() || undefined;
    const auditEntry: DsrAuditEntry = Object.freeze({
      id: makeAuditId(),
      dsrId: current.id,
      empId: current.empId,
      action: decision,
      actor: reviewer,
      at: now,
      note: trimmedNote,
      previousStatus: current.status,
    });
    const nextAudit = sealAudit([...(current.audit ?? []), auditEntry]);
    const updated: DsrEntry = Object.freeze({
      ...current,
      status: decision,
      reviewedBy: reviewer,
      reviewedAt: now,
      reviewNote: trimmedNote,
      audit: nextAudit,
    });
    const ledgerAdditions = assertAppendOnly(current.id, current.audit, nextAudit);
    list[idx] = updated;
    all[empId] = list;
    writeAll(all);
    commitLedger(ledgerAdditions);
    return updated;
  }
  throw new Error(`DSR ${entryId} not found.`);
}

/** Flat, newest-first audit trail across a set of employees (for manager review log). */
export function listAuditForEmployees(empIds: string[], limit = 100): readonly DsrAuditEntry[] {
  const all = readAll();
  const out: DsrAuditEntry[] = [];
  for (const id of empIds) {
    for (const e of all[id] ?? []) {
      for (const a of e.audit ?? []) out.push(a);
    }
  }
  return sealAudit(out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit));
}


export { todayKey };
