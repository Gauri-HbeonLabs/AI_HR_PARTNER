import { useEffect, useState } from "react";

export type AlertStatus = "simulated" | "queued" | "delivered" | "failed";

export type LogEntry = {
  id: string;
  actorId: string;
  type: "alert" | "settings";
  channel?: "email" | "sms";
  destination?: string;
  event?: string;
  status?: AlertStatus;
  change?: string;
  detail?: string;
  createdAt: string; // ISO string
};

/** @deprecated Use LogEntry */
export type AlertLogEntry = LogEntry;

const KEY = (actorId: string) => `oncloud:alert-log:v1:${actorId}`;
const CHANNEL = "oncloud:alert-log:change";

function read(actorId: string): LogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY(actorId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LogEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function write(actorId: string, entries: LogEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY(actorId), JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(CHANNEL, { detail: actorId }));
  } catch {
    /* ignore */
  }
}

export function getAlertLog(actorId: string): LogEntry[] {
  return read(actorId);
}

export function appendAlertLog(
  actorId: string,
  entry: Omit<LogEntry, "id" | "createdAt" | "type">,
): LogEntry {
  const entries = read(actorId);
  const full: LogEntry = {
    ...entry,
    type: "alert",
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  write(actorId, [full, ...entries].slice(0, 200));
  return full;
}

export function appendSettingsLog(
  actorId: string,
  change: string,
  detail?: string,
): LogEntry {
  const entries = read(actorId);
  const full: LogEntry = {
    actorId,
    type: "settings",
    change,
    detail,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  write(actorId, [full, ...entries].slice(0, 200));
  return full;
}

export function useAlertLog(actorId: string) {
  const [entries, setEntries] = useState<LogEntry[]>(() => read(actorId));
  useEffect(() => {
    setEntries(read(actorId));
    const onChange = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id === actorId) setEntries(read(actorId));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY(actorId)) setEntries(read(actorId));
    };
    window.addEventListener(CHANNEL, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANNEL, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [actorId]);
  return entries;
}

export function exportAlertLogCsv(actorId: string, actorName?: string) {
  const entries = read(actorId);
  const headers = ["Timestamp", "Type", "Channel", "Destination", "Event", "Status", "Change", "Detail"] as const;

  function esc(v: string): string {
    const s = String(v ?? "");
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  const lines = [headers.map(esc).join(",")];
  for (const e of entries) {
    lines.push(
      [
        e.createdAt,
        e.type,
        e.channel ?? "",
        e.destination ?? "",
        e.event ?? "",
        e.status ?? "",
        e.change ?? "",
        e.detail ?? "",
      ]
        .map(esc)
        .join(","),
    );
  }

  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const safeName = (actorName ?? actorId).trim().replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `alert_audit_${safeName}_${stamp}.csv`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

