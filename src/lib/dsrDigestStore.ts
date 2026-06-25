// Digest queue for DSR alerts. Items dispatched for actors whose channel
// frequency is hourly / daily / weekly are buffered here and flushed as a
// single combined notification/log entry when the period elapses.

import type { Channel, Frequency } from "./contactPrefsStore";
import { getContactPrefs, getFrequency } from "./contactPrefsStore";
import { pushNotification, type NotificationKind } from "./notificationsStore";
import { appendAlertLog } from "./alertLogStore";

export type PendingItem = Readonly<{
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  assignmentId?: string;
  queuedAt: string;
  /** STRICT: true for preview-only items. Must never be queued or flushed. */
  isSample?: boolean;
}>;

type Bucket = {
  items: PendingItem[];
  lastFlushAt: string; // ISO
};

type DigestState = {
  // keyed by `${actorId}:${channel}`
  buckets: Record<string, Bucket>;
};

const KEY = "oncloud:dsr-digest:v1";

function read(): DigestState {
  if (typeof window === "undefined") return { buckets: {} };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { buckets: {} };
    const parsed = JSON.parse(raw) as DigestState;
    return { buckets: parsed.buckets ?? {} };
  } catch { return { buckets: {} }; }
}

function write(state: DigestState) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

function bucketKey(actorId: string, channel: Channel): string {
  return `${actorId}:${channel}`;
}

const HOUR_MS = 60 * 60 * 1000;

// ── Timezone helpers ────────────────────────────────────────────────────
// Convert a wall-clock moment in `tz` (Y, M, D, H, min) to a UTC timestamp.
function zonedTimeToUtc(y: number, m: number, d: number, h: number, min: number, tz: string): number {
  const naiveUtc = Date.UTC(y, m - 1, d, h, min);
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const parts = dtf.formatToParts(new Date(naiveUtc));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const hh = +get("hour") === 24 ? 0 : +get("hour");
  const asUtc = Date.UTC(+get("year"), +get("month") - 1, +get("day"), hh, +get("minute"));
  const offset = asUtc - naiveUtc;
  return naiveUtc - offset;
}

// Current wall-clock components in `tz`.
function nowInTz(now: number, tz: string): { y: number; m: number; d: number; h: number; min: number; weekday: number } {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false,
  });
  const parts = dtf.formatToParts(new Date(now));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const wkMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hh = +get("hour") === 24 ? 0 : +get("hour");
  return {
    y: +get("year"), m: +get("month"), d: +get("day"),
    h: hh, min: +get("minute"),
    weekday: wkMap[get("weekday")] ?? 0,
  };
}

/** Buffer a single DSR alert for an actor+channel digest.
 *  STRICT: rejects sample items (isSample === true) to ensure they never enter delivery channels. */
export function enqueueDigest(
  actorId: string,
  channel: Channel,
  item: Omit<PendingItem, "id" | "queuedAt">,
) {
  if ((item as Partial<PendingItem>).isSample === true) {
    throw new Error("Sample items are preview-only and cannot be enqueued for delivery.");
  }
  const state = read();
  const k = bucketKey(actorId, channel);
  const existing = state.buckets[k] ?? { items: [], lastFlushAt: new Date().toISOString() };
  const next: PendingItem = {
    ...item,
    id: `pi_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`,
    queuedAt: new Date().toISOString(),
  };
  existing.items = [...existing.items, next].slice(-200);
  state.buckets[k] = existing;
  write(state);
}

export function getPendingCount(actorId: string, channel: Channel): number {
  const state = read();
  const items = state.buckets[bucketKey(actorId, channel)]?.items ?? [];
  return items.filter((i) => !i.isSample).length;
}

export function getPendingItems(actorId: string, channel: Channel): PendingItem[] {
  const state = read();
  const items = state.buckets[bucketKey(actorId, channel)]?.items ?? [];
  return items.filter((i) => !i.isSample);
}

/** Most-recent scheduled fire time (UTC ms) for an actor's freq/channel preference. */
function lastScheduledFire(actorId: string, freq: Frequency, now: number): number | null {
  const prefs = getContactPrefs(actorId);
  const tz = prefs.digestTimezone || "UTC";
  if (freq === "hourly") {
    return now - HOUR_MS;
  }
  if (freq === "daily") {
    const n = nowInTz(now, tz);
    const todayFire = zonedTimeToUtc(n.y, n.m, n.d, prefs.dailyDigestHour, 0, tz);
    if (now >= todayFire) return todayFire;
    // Yesterday's fire
    return todayFire - 24 * HOUR_MS;
  }
  if (freq === "weekly") {
    const n = nowInTz(now, tz);
    const target = prefs.weeklyDigestWeekday;
    // Days since most recent occurrence of target weekday (0 if today)
    let daysBack = (n.weekday - target + 7) % 7;
    // Build today's-shifted date at the configured hour:
    let fire = zonedTimeToUtc(n.y, n.m, n.d, prefs.weeklyDigestHour, 0, tz) - daysBack * 24 * HOUR_MS;
    if (daysBack === 0 && now < fire) {
      // Today is the scheduled day but hour hasn't passed yet → use last week's.
      fire -= 7 * 24 * HOUR_MS;
    }
    return fire;
  }
  return null;
}

/** Next scheduled fire time (UTC ms) for an actor's freq/channel preference. */
export function nextScheduledFire(actorId: string, freq: Frequency, now: number = Date.now()): number | null {
  const prefs = getContactPrefs(actorId);
  const tz = prefs.digestTimezone || "UTC";
  if (freq === "hourly") return now + HOUR_MS;
  if (freq === "daily") {
    const n = nowInTz(now, tz);
    const todayFire = zonedTimeToUtc(n.y, n.m, n.d, prefs.dailyDigestHour, 0, tz);
    return now < todayFire ? todayFire : todayFire + 24 * HOUR_MS;
  }
  if (freq === "weekly") {
    const n = nowInTz(now, tz);
    const target = prefs.weeklyDigestWeekday;
    const daysAhead = (target - n.weekday + 7) % 7;
    let fire = zonedTimeToUtc(n.y, n.m, n.d, prefs.weeklyDigestHour, 0, tz) + daysAhead * 24 * HOUR_MS;
    if (daysAhead === 0 && now >= fire) fire += 7 * 24 * HOUR_MS;
    return fire;
  }
  return null;
}

// Frozen, module-scoped sample titles. Pure data — no storage, no I/O.
const REALISTIC_SAMPLE_ITEMS: ReadonlyArray<Readonly<{ title: string }>> = Object.freeze([
  Object.freeze({ title: "Aarav Sharma submitted DSR — Completed auth-service refactor, 3 PRs merged" }),
  Object.freeze({ title: "Priya Nair submitted DSR — Dashboard analytics module 80% done, blocked on design tokens" }),
  Object.freeze({ title: "Rahul Mehta submitted DSR — Fixed 5 staging bugs, deployed hotfix v2.4.1" }),
  Object.freeze({ title: "Sneha Iyer submitted DSR — Onboarded 2 new clients, updated API documentation" }),
  Object.freeze({ title: "Vikram Patel approved Aarav Sharma's DSR — LGTM, good test coverage on the refactor" }),
  Object.freeze({ title: "Ananya Reddy submitted DSR — Mobile app v1.3 beta signed off, 12 closed tickets" }),
  Object.freeze({ title: "Karthik Nair requested changes on Rahul Mehta's DSR — Need rollback plan for hotfix" }),
  Object.freeze({ title: "Deepa Krishnan submitted DSR — Security audit passed, rotated all service keys" }),
  Object.freeze({ title: "Arjun Bansal submitted DSR — CI/CD pipeline migrated to GitHub Actions, build time -40%" }),
  Object.freeze({ title: "Meera Joshi approved Sneha Iyer's DSR — Clean docs, nice work on the client runbooks" }),
]);

/** Pure, in-memory factory for preview-only sample items.
 *  GUARANTEE: does not read or write localStorage/DB. Returns frozen objects
 *  marked isSample=true so guards in enqueueDigest/flushBucket reject them. */
function buildSampleItems(
  sources: ReadonlyArray<{ title: string }>,
  nowIso: string,
): ReadonlyArray<PendingItem> {
  return sources.map((s, idx) => Object.freeze({
    id: `sample_${idx}_${Math.random().toString(36).slice(2, 8)}`,
    kind: "info" as NotificationKind,
    title: s.title,
    body: "",
    queuedAt: nowIso,
    isSample: true as const,
  }));
}

/** Build the title/body that a digest flush would emit right now.
 *  STRICT: when no real pending items exist, sample items are generated
 *  purely in-memory via buildSampleItems() and are NEVER persisted to
 *  localStorage or any backing store. No write() call occurs on this path. */
export function previewDigest(
  actorId: string,
  channel: Channel,
  freq: Frequency,
  sampleItems?: ReadonlyArray<{ title: string }>,
): { title: string; body: string; count: number; usingSample: boolean } {
  const pending = getPendingItems(actorId, channel); // read-only
  const usingSample = pending.length === 0;
  const items: ReadonlyArray<PendingItem> = usingSample
    ? buildSampleItems(sampleItems ?? REALISTIC_SAMPLE_ITEMS, new Date().toISOString())
    : pending;
  // NOTE: intentionally no write(state) / no enqueueDigest() here.
  const count = items.length;
  const label = freq === "hourly" ? "Hourly" : freq === "weekly" ? "Weekly" : "Daily";
  const title = `${label} DSR digest — ${count} update${count === 1 ? "" : "s"}`;
  const preview = items.slice(0, 5).map((i) => `• ${i.title}`).join("\n");
  const body = count > 5 ? `${preview}\n…and ${count - 5} more` : preview;
  return { title, body, count, usingSample };
}

export function isDue(actorId: string, channel: Channel, now: number = Date.now()): boolean {
  const freq = getFrequency(actorId, channel);
  if (freq === "instant" || freq === "off") return false;
  const state = read();
  const b = state.buckets[bucketKey(actorId, channel)];
  if (!b || b.items.length === 0) return false;
  const last = new Date(b.lastFlushAt).getTime();
  const fire = lastScheduledFire(actorId, freq, now);
  if (fire === null) return false;
  return last < fire && now >= fire;
}

/** Flush a single bucket immediately and emit the combined alert.
 *  STRICT: skips any sample items (isSample === true) so they never leave the preview. */
export function flushBucket(actorId: string, channel: Channel): number {
  const state = read();
  const k = bucketKey(actorId, channel);
  const b = state.buckets[k];
  const realItems = b?.items.filter((i) => !i.isSample) ?? [];
  if (realItems.length === 0) {
    if (b) { b.lastFlushAt = new Date().toISOString(); write(state); }
    return 0;
  }
  const count = realItems.length;
  const freq = getFrequency(actorId, channel);
  const label = freq === "hourly" ? "Hourly" : freq === "weekly" ? "Weekly" : "Daily";
  const title = `${label} DSR digest — ${count} update${count === 1 ? "" : "s"}`;
  const preview = realItems.slice(0, 5).map((i) => `• ${i.title}`).join("\n");
  const body = count > 5 ? `${preview}\n…and ${count - 5} more` : preview;

  if (channel === "bell") {
    pushNotification({
      kind: realItems[realItems.length - 1]!.kind,
      title,
      body,
      audience: [actorId],
      assignmentId: realItems[realItems.length - 1]!.assignmentId,
    });
  } else {
    const prefs = getContactPrefs(actorId);
    appendAlertLog(actorId, {
      actorId,
      channel,
      destination: channel === "email" ? prefs.email : prefs.phone,
      event: "dsr_digest",
      status: "simulated",
      detail: `${title} — ${body.replace(/\n/g, " | ")}`,
    });
  }

  state.buckets[k] = { items: [], lastFlushAt: new Date().toISOString() };
  write(state);
  return count;
}

/** Flush every bucket that has reached its frequency window. */
export function flushDueDigests(now: number = Date.now()): number {
  const state = read();
  let flushed = 0;
  for (const k of Object.keys(state.buckets)) {
    const [actorId, channel] = k.split(":") as [string, Channel];
    if (isDue(actorId, channel, now)) flushed += flushBucket(actorId, channel);
  }
  return flushed;
}

/** Force-flush all pending items for an actor across channels (UI action). */
export function flushAllForActor(actorId: string): number {
  let total = 0;
  for (const channel of ["bell", "email", "sms"] as Channel[]) {
    if (getPendingCount(actorId, channel) > 0) total += flushBucket(actorId, channel);
  }
  return total;
}
