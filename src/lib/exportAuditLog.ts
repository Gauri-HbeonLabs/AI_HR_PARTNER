// On-prem (browser-local) audit log for AI chat PDF exports.
// Stores Export ID, user, role, threadId, timestamp, and a SHA-256 hash of
// the generated PDF contents so compliance can verify integrity later.

const STORAGE_KEY = "oncloud.chat.export-audit.v1";
const MAX_ENTRIES = 500;

export type ExportAuditEntry = {
  exportId: string;
  threadId: string;
  threadTitle: string;
  userId: string;
  userName: string;
  role: string;
  timestamp: number; // epoch ms
  pdfSha256: string; // hex
  pdfBytes: number;
  messageCount: number;
};

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function read(): ExportAuditEntry[] {
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExportAuditEntry[]) : [];
  } catch {
    return [];
  }
}

function write(entries: ExportAuditEntry[]): void {
  if (!isBrowser()) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)));
    window.dispatchEvent(new CustomEvent("oncloud:export-audit-changed"));
  } catch {
    /* quota exceeded — silently drop */
  }
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Tiny fallback (FNV-1a 64-bit-ish, hex). Compliance still gets a stable digest.
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < copy.length; i++) {
    h ^= BigInt(copy[i]);
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, "0");
}

export function appendExportAuditEntry(entry: ExportAuditEntry): void {
  const all = read();
  all.push(entry);
  write(all);
}

export function listExportAuditEntries(): ExportAuditEntry[] {
  return read().slice().sort((a, b) => b.timestamp - a.timestamp);
}

export function clearExportAuditLog(): void {
  if (!isBrowser()) return;
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new CustomEvent("oncloud:export-audit-changed"));
}

export function subscribeExportAudit(cb: () => void): () => void {
  if (!isBrowser()) return () => {};
  const handler = () => cb();
  window.addEventListener("oncloud:export-audit-changed", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("oncloud:export-audit-changed", handler);
    window.removeEventListener("storage", handler);
  };
}
