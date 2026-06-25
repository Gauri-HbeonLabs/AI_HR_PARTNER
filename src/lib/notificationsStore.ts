// Local notifications feed for Agentic AI lifecycle events.
// Stored in localStorage so the bell badge survives reloads and stays in
// sync across tabs (via the `storage` event). Components also subscribe
// via a small in-memory pub/sub for instant in-tab updates.

import { useEffect, useState } from "react";

export type NotificationKind =
  | "ai_submission_pending"
  | "verification_approved"
  | "verification_rejected"
  | "dsr_submitted"
  | "dsr_approved"
  | "dsr_rejected";

export type AppNotification = Readonly<{
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  assignmentId?: string;
  /** Actor IDs allowed to see this notification. Undefined = visible to everyone (legacy). */
  audience?: ReadonlyArray<string>;
  createdAt: string;
  read: boolean;
}>;

const KEY = "oncloud:notifications:v1";
const MAX = 100;
const CHANNEL = "oncloud:notifications:change";

function read(): AppNotification[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(window.localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
function write(v: AppNotification[]) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(KEY, JSON.stringify(v.slice(0, MAX))); } catch { /* ignore */ }
  try { window.dispatchEvent(new CustomEvent(CHANNEL, { detail: v[0] })); } catch { /* ignore */ }
}

export function listNotifications(): AppNotification[] {
  return read().slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function unreadCount(): number {
  return read().filter((n) => !n.read).length;
}

export function pushNotification(
  input: Omit<AppNotification, "id" | "createdAt" | "read"> & { dedupeKey?: string },
): AppNotification {
  const all = read();
  if (input.dedupeKey) {
    // Suppress duplicates within a 30s window keyed by assignment+kind.
    const recent = all.find(
      (n) =>
        n.assignmentId === input.assignmentId &&
        n.kind === input.kind &&
        Date.now() - new Date(n.createdAt).getTime() < 30_000,
    );
    if (recent) return recent;
  }
  const n: AppNotification = {
    id: `ntf_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`,
    kind: input.kind,
    title: input.title,
    body: input.body,
    assignmentId: input.assignmentId,
    audience: input.audience,
    createdAt: new Date().toISOString(),
    read: false,
  };
  write([n, ...all]);
  return n;
}

/** Filters a list to notifications visible to the given actor. */
export function visibleTo(items: AppNotification[], actorId: string): AppNotification[] {
  return items.filter((n) => !n.audience || n.audience.includes(actorId));
}

export function markAllRead() {
  const all = read().map((n) => ({ ...n, read: true }));
  write(all);
}

export function clearNotifications() {
  write([]);
}

export function subscribeNotifications(cb: (latest?: AppNotification) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (e: Event) => cb((e as CustomEvent<AppNotification | undefined>).detail);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener(CHANNEL, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANNEL, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

export function useNotifications() {
  const [items, setItems] = useState<AppNotification[]>(() => listNotifications());
  useEffect(() => subscribeNotifications(() => setItems(listNotifications())), []);
  return { items, unread: items.filter((n) => !n.read).length };
}
