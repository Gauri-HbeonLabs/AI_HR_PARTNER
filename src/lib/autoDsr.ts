// Automatic DSR generation — timezone-aware client-side scheduler.
//
// Every teammate (human employee or AI agent) gets a per-day "auto DSR" draft
// generated from the day's agentic-assignment activity. Drafts move through
// states: draft → submitted → approved | rejected. The scheduler ticks every
// minute; for each teammate it computes the current local date+time in their
// configured IANA timezone and, once the local clock crosses their cutoff
// hour, materialises today's draft (idempotent — never overwrites a draft
// that already exists for that local date).

import { employees as humanEmployees } from "./employees";
import { listAgents, listAssignments, type Assignment } from "./agenticStore";
import { dispatchDsrAlert } from "./dsrAlertDispatcher";

export type AutoDsrStatus = "draft" | "submitted" | "approved" | "rejected";
export type TeammateKind = "human" | "agent";

export type AutoDsrTask = { title: string; hours: number; source: "assignment" | "manual"; assignmentId?: string };

export type AutoDsr = {
  id: string;              // `${kind}:${teammateId}:${localDate}`
  teammateId: string;
  teammateName: string;
  teammateRole: string;
  kind: TeammateKind;
  localDate: string;       // YYYY-MM-DD in teammate's timezone
  timezone: string;        // IANA tz at generation time
  generatedAt: string;     // ISO
  tasks: AutoDsrTask[];
  totalHours: number;
  blockers?: string;
  tomorrow?: string;
  status: AutoDsrStatus;
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  source: "auto" | "auto+edited";
};

export type TeammateAutoSettings = {
  enabled: boolean;
  timezone: string;     // IANA, e.g. "Asia/Kolkata"
  cutoffHour: number;   // 0-23, local time. Draft generated at >= this hour.
  autoApprove?: boolean; // agents: skip review and approve immediately
};

const DSR_KEY = "oncloud:auto-dsr:entries:v2";
const SETTINGS_KEY = "oncloud:auto-dsr:settings:v2";
const GLOBAL_KEY = "oncloud:auto-dsr:global:v1";

export type GlobalSettings = {
  enabled: boolean;
  defaultTimezone: string;
  defaultCutoffHour: number;
  defaultAgentAutoApprove: boolean;
  lastTickAt?: string;
};

const DEFAULT_GLOBAL: GlobalSettings = {
  enabled: true,
  defaultTimezone: typeof Intl !== "undefined"
    ? Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"
    : "Asia/Kolkata",
  defaultCutoffHour: 18,
  defaultAgentAutoApprove: false,
};

// ── storage helpers ───────────────────────────────────────────────────────
function read<T>(k: string, fb: T): T {
  if (typeof window === "undefined") return fb;
  try { return JSON.parse(window.localStorage.getItem(k) || "null") ?? fb; } catch { return fb; }
}
function write(k: string, v: unknown) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ }
}

// ── subscribers ───────────────────────────────────────────────────────────
const listeners = new Set<() => void>();
let storeVersion = 0;
function emit() { storeVersion++; for (const l of listeners) l(); }
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function getStoreVersion(): number { return storeVersion; }


// ── global settings ───────────────────────────────────────────────────────
export function getGlobal(): GlobalSettings {
  return { ...DEFAULT_GLOBAL, ...read<Partial<GlobalSettings>>(GLOBAL_KEY, {}) };
}
export function updateGlobal(patch: Partial<GlobalSettings>) {
  write(GLOBAL_KEY, { ...getGlobal(), ...patch });
  emit();
}

// ── per-teammate settings ─────────────────────────────────────────────────
type SettingsMap = Record<string, TeammateAutoSettings>;
function teammateKey(kind: TeammateKind, id: string) { return `${kind}:${id}`; }

export function getSettings(kind: TeammateKind, id: string): TeammateAutoSettings {
  const g = getGlobal();
  const all = read<SettingsMap>(SETTINGS_KEY, {});
  const base: TeammateAutoSettings = {
    enabled: true,
    timezone: g.defaultTimezone,
    cutoffHour: g.defaultCutoffHour,
    autoApprove: kind === "agent" ? g.defaultAgentAutoApprove : false,
  };
  return { ...base, ...all[teammateKey(kind, id)] };
}
export function updateSettings(kind: TeammateKind, id: string, patch: Partial<TeammateAutoSettings>) {
  const all = read<SettingsMap>(SETTINGS_KEY, {});
  const key = teammateKey(kind, id);
  all[key] = { ...getSettings(kind, id), ...patch };
  write(SETTINGS_KEY, all);
  emit();
}

// ── tz helpers ────────────────────────────────────────────────────────────
function fmtParts(d: Date, tz: string) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute") };
  } catch {
    return { y: String(d.getFullYear()), m: String(d.getMonth() + 1).padStart(2, "0"), d: String(d.getDate()).padStart(2, "0"), h: String(d.getHours()).padStart(2, "0"), min: String(d.getMinutes()).padStart(2, "0") };
  }
}
export function localDateInTz(d: Date, tz: string): string {
  const p = fmtParts(d, tz); return `${p.y}-${p.m}-${p.d}`;
}
export function localHourInTz(d: Date, tz: string): number {
  return Number(fmtParts(d, tz).h);
}

// ── entries storage ───────────────────────────────────────────────────────
function readEntries(): AutoDsr[] { return read<AutoDsr[]>(DSR_KEY, []); }
function writeEntries(v: AutoDsr[]) { write(DSR_KEY, v); }

export function listAutoDsrs(opts: { kind?: TeammateKind; status?: AutoDsrStatus; teammateId?: string } = {}): AutoDsr[] {
  let list = readEntries();
  if (opts.kind) list = list.filter((e) => e.kind === opts.kind);
  if (opts.status) list = list.filter((e) => e.status === opts.status);
  if (opts.teammateId) list = list.filter((e) => e.teammateId === opts.teammateId);
  return list.sort((a, b) => (b.localDate + b.generatedAt).localeCompare(a.localDate + a.generatedAt));
}

export function getAutoDsr(id: string): AutoDsr | undefined {
  return readEntries().find((e) => e.id === id);
}

function upsertEntry(next: AutoDsr) {
  const all = readEntries();
  const idx = all.findIndex((e) => e.id === next.id);
  if (idx >= 0) all[idx] = next; else all.unshift(next);
  writeEntries(all.slice(0, 2000));
  emit();
}

// ── draft generation from assignments ─────────────────────────────────────
function isAssignmentForDay(a: Assignment, localDate: string, tz: string): boolean {
  const ds = [a.submittedAt, a.reviewedAt, a.createdAt].filter(Boolean) as string[];
  return ds.some((iso) => localDateInTz(new Date(iso), tz) === localDate);
}

function tasksFromAssignments(items: Assignment[]): AutoDsrTask[] {
  return items.map((a) => {
    // Heuristic hours: verified=2, submitted=1.5, in_progress=1, rejected=0.5, open=0
    const hours = a.status === "verified" ? 2
      : a.status === "submitted" ? 1.5
      : a.status === "in_progress" ? 1
      : a.status === "rejected" ? 0.5
      : 0;
    const tag = a.status === "verified" ? "✅"
      : a.status === "submitted" ? "🟡"
      : a.status === "in_progress" ? "🔧"
      : a.status === "rejected" ? "↩️"
      : "•";
    return { title: `${tag} ${a.title}${a.project ? ` · ${a.project}` : ""}`, hours, source: "assignment" as const, assignmentId: a.id };
  });
}

function pendingBlockers(items: Assignment[]): string | undefined {
  const stuck = items.filter((a) => a.status === "rejected" || a.status === "in_progress");
  if (stuck.length === 0) return undefined;
  return stuck.slice(0, 3).map((a) => `${a.title}${a.status === "rejected" ? " (rework)" : ""}`).join("; ");
}

function nextDayPlan(items: Assignment[]): string | undefined {
  const open = items.filter((a) => a.status === "open" || a.status === "in_progress");
  if (open.length === 0) return undefined;
  return `Continue: ${open.slice(0, 3).map((a) => a.title).join("; ")}`;
}

type TeammateRef = { kind: TeammateKind; id: string; name: string; role: string };

function allTeammates(): TeammateRef[] {
  const humans: TeammateRef[] = humanEmployees.map((e) => ({ kind: "human", id: e.id, name: e.n, role: e.role }));
  const agents: TeammateRef[] = listAgents().map((a) => ({ kind: "agent", id: a.id, name: a.name, role: a.role }));
  return [...humans, ...agents];
}

export function generateDraftFor(
  ref: TeammateRef,
  localDate: string,
  tz: string,
  now: Date = new Date(),
  opts: { overwrite?: boolean; force?: boolean } = {},
): AutoDsr | null {
  const id = `${ref.kind}:${ref.id}:${localDate}`;
  const existing = getAutoDsr(id);
  if (existing && !opts.overwrite) return existing;
  const settings = getSettings(ref.kind, ref.id);
  const mine = listAssignments().filter(
    (a) => a.assigneeKind === ref.kind && a.assigneeId === ref.id && isAssignmentForDay(a, localDate, tz),
  );
  const tasks = tasksFromAssignments(mine);
  const totalHours = Math.round(tasks.reduce((s, t) => s + t.hours, 0) * 10) / 10;
  const status: AutoDsrStatus = (ref.kind === "agent" && settings.autoApprove) ? "approved" : "draft";
  const entry: AutoDsr = {
    id,
    teammateId: ref.id,
    teammateName: ref.name,
    teammateRole: ref.role,
    kind: ref.kind,
    localDate,
    timezone: tz,
    generatedAt: now.toISOString(),
    tasks,
    totalHours,
    blockers: pendingBlockers(mine),
    tomorrow: nextDayPlan(mine),
    status,
    reviewedBy: status === "approved" ? "Auto-approved" : undefined,
    reviewedAt: status === "approved" ? now.toISOString() : undefined,
    source: "auto",
  };
  upsertEntry(entry);
  if (status === "approved") {
    dispatchDsrAlert({
      kind: "dsr_approved",
      title: "DSR auto-approved",
      body: `${ref.name}'s daily report for ${localDate} was auto-approved (${totalHours}h).`,
      entryId: entry.id,
      teammateName: ref.name,
      localDate,
    });
  }
  return entry;
}

// ── scheduler ─────────────────────────────────────────────────────────────
export type TickResult = { generated: number; skipped: number; tz: string; tickedAt: string };

export function runTick(now: Date = new Date()): TickResult {
  const g = getGlobal();
  let generated = 0, skipped = 0;
  if (!g.enabled) {
    updateGlobal({ lastTickAt: now.toISOString() });
    return { generated, skipped, tz: g.defaultTimezone, tickedAt: now.toISOString() };
  }
  for (const t of allTeammates()) {
    const s = getSettings(t.kind, t.id);
    if (!s.enabled) { skipped++; continue; }
    const localDate = localDateInTz(now, s.timezone);
    const localHour = localHourInTz(now, s.timezone);
    const id = `${t.kind}:${t.id}:${localDate}`;
    if (getAutoDsr(id)) { skipped++; continue; }
    if (localHour < s.cutoffHour) { skipped++; continue; }
    generateDraftFor(t, localDate, s.timezone, now);
    generated++;
  }
  updateGlobal({ lastTickAt: now.toISOString() });
  return { generated, skipped, tz: g.defaultTimezone, tickedAt: now.toISOString() };
}

// Manual “run now” for a single teammate, bypassing the cutoff.
export function generateNow(kind: TeammateKind, id: string, now: Date = new Date()): AutoDsr | null {
  const ref = allTeammates().find((t) => t.kind === kind && t.id === id);
  if (!ref) return null;
  const s = getSettings(kind, id);
  const localDate = localDateInTz(now, s.timezone);
  return generateDraftFor(ref, localDate, s.timezone, now, { overwrite: true, force: true });
}

// ── mutations on entries ──────────────────────────────────────────────────
export function updateDraft(id: string, patch: { tasks?: AutoDsrTask[]; blockers?: string; tomorrow?: string }): AutoDsr {
  const cur = getAutoDsr(id);
  if (!cur) throw new Error("Draft not found");
  if (cur.status !== "draft" && cur.status !== "rejected") throw new Error("Only drafts can be edited");
  const tasks = patch.tasks ?? cur.tasks;
  const totalHours = Math.round(tasks.reduce((s, t) => s + (Number(t.hours) || 0), 0) * 10) / 10;
  const next: AutoDsr = { ...cur, tasks, totalHours, blockers: patch.blockers ?? cur.blockers, tomorrow: patch.tomorrow ?? cur.tomorrow, source: "auto+edited" };
  upsertEntry(next);
  return next;
}

export function submitDraft(id: string): AutoDsr {
  const cur = getAutoDsr(id);
  if (!cur) throw new Error("Draft not found");
  if (cur.status !== "draft" && cur.status !== "rejected") throw new Error("Only drafts can be submitted");
  const next: AutoDsr = { ...cur, status: "submitted", submittedAt: new Date().toISOString(), reviewedBy: undefined, reviewedAt: undefined, reviewNote: undefined };
  upsertEntry(next);
  dispatchDsrAlert({
    kind: "dsr_submitted",
    title: "DSR submitted for review",
    body: `${cur.teammateName} submitted their ${cur.localDate} report (${cur.totalHours}h) — awaiting reviewer.`,
    entryId: next.id,
    teammateName: cur.teammateName,
    localDate: cur.localDate,
  });
  return next;
}

export function reviewDraft(id: string, decision: "approved" | "rejected", reviewer: string, note?: string): AutoDsr {
  const cur = getAutoDsr(id);
  if (!cur) throw new Error("Draft not found");
  if (cur.status !== "submitted") throw new Error("Only submitted reports can be reviewed");
  const next: AutoDsr = { ...cur, status: decision, reviewedBy: reviewer, reviewedAt: new Date().toISOString(), reviewNote: note?.trim() || undefined };
  upsertEntry(next);
  dispatchDsrAlert({
    kind: decision === "approved" ? "dsr_approved" : "dsr_rejected",
    title: decision === "approved" ? "DSR approved" : "DSR sent back for changes",
    body: `${reviewer} ${decision === "approved" ? "approved" : "rejected"} ${cur.teammateName}'s ${cur.localDate} report${note?.trim() ? ` — ${note.trim()}` : ""}.`,
    entryId: next.id,
    teammateName: cur.teammateName,
    localDate: cur.localDate,
  });
  return next;
}

export function deleteDraft(id: string) {
  const all = readEntries().filter((e) => e.id !== id);
  writeEntries(all);
  emit();
}

// ── react helper ──────────────────────────────────────────────────────────
import { useMemo, useSyncExternalStore } from "react";

// Snapshot caches keyed by call args. Each entry stores the version at which
// the value was computed plus the cached value reference. useSyncExternalStore
// REQUIRES getSnapshot to return a stable reference between calls when the
// store hasn't changed — otherwise React loops forever (error #185).
const dsrsCache = new Map<string, { v: number; value: AutoDsr[] }>();
const globalCache: { v: number; value: GlobalSettings | null } = { v: -1, value: null };
const settingsCache = new Map<string, { v: number; value: TeammateAutoSettings }>();

function dsrsSnapshot(opts: { kind?: TeammateKind; status?: AutoDsrStatus; teammateId?: string }): AutoDsr[] {
  const key = `${opts.kind ?? ""}|${opts.status ?? ""}|${opts.teammateId ?? ""}`;
  const hit = dsrsCache.get(key);
  if (hit && hit.v === storeVersion) return hit.value;
  const value = listAutoDsrs(opts);
  dsrsCache.set(key, { v: storeVersion, value });
  return value;
}
function globalSnapshot(): GlobalSettings {
  if (globalCache.value && globalCache.v === storeVersion) return globalCache.value;
  const value = getGlobal();
  globalCache.v = storeVersion;
  globalCache.value = value;
  return value;
}
function settingsSnapshot(kind: TeammateKind, id: string): TeammateAutoSettings {
  const key = `${kind}:${id}`;
  const hit = settingsCache.get(key);
  if (hit && hit.v === storeVersion) return hit.value;
  const value = getSettings(kind, id);
  settingsCache.set(key, { v: storeVersion, value });
  return value;
}

export function useAutoDsrs(opts: { kind?: TeammateKind; status?: AutoDsrStatus; teammateId?: string } = {}): AutoDsr[] {
  const key = `${opts.kind ?? ""}|${opts.status ?? ""}|${opts.teammateId ?? ""}`;
  // Stable snapshot fn per key so identity doesn't change between renders.
  const getSnap = useMemo(() => () => dsrsSnapshot({
    kind: key.split("|")[0] as TeammateKind || undefined,
    status: key.split("|")[1] as AutoDsrStatus || undefined,
    teammateId: key.split("|")[2] || undefined,
  }), [key]);
  return useSyncExternalStore(subscribe, getSnap, () => []);
}
export function useAutoGlobal(): GlobalSettings {
  return useSyncExternalStore(subscribe, globalSnapshot, () => DEFAULT_GLOBAL);
}
export function useAutoSettings(kind: TeammateKind, id: string): TeammateAutoSettings {
  const getSnap = useMemo(() => () => settingsSnapshot(kind, id), [kind, id]);
  return useSyncExternalStore(
    subscribe,
    getSnap,
    () => ({ enabled: true, timezone: DEFAULT_GLOBAL.defaultTimezone, cutoffHour: DEFAULT_GLOBAL.defaultCutoffHour, autoApprove: false }),
  );
}


export function teammatesList(): TeammateRef[] { return allTeammates(); }

export const COMMON_TIMEZONES = [
  "Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo", "Asia/Hong_Kong",
  "Europe/London", "Europe/Berlin", "Europe/Paris", "Europe/Madrid",
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Sao_Paulo",
  "Australia/Sydney", "Pacific/Auckland", "UTC",
];
