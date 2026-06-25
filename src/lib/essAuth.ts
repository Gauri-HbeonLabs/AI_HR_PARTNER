// Local-only ESS auth + credentials store. No real backend — credentials and
// session tokens live in localStorage. Designed so the existing essApi can be
// fulfilled fully in-browser for the prototype.

import { useSyncExternalStore } from "react";
import { employees, type Employee } from "./employees";

const CRED_KEY = "oncloud:ess:credentials:v1";
const SESSIONS_KEY = "oncloud:ess:sessions:v1";

export type EssRole = "employee" | "manager" | "hr-admin";

export type EssCredential = {
  empId: string;          // EMP-xxxx
  email: string;          // login email (lower-cased)
  passwordHash: string;   // SHA-256 hex (prototype only)
  role: EssRole;
  enabled: boolean;
  mustReset: boolean;     // force change on next login
  createdAt: number;
  updatedAt: number;
  lastLoginAt?: number;
};

type Sessions = Record<string, { empId: string; issuedAt: number }>;

const subs = new Set<() => void>();
function notify() { subs.forEach((s) => s()); }
function subscribe(cb: () => void) { subs.add(cb); return () => { subs.delete(cb); }; }

function loadCreds(): EssCredential[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(window.localStorage.getItem(CRED_KEY) || "[]"); } catch { return []; }
}
function saveCreds(list: EssCredential[]) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(CRED_KEY, JSON.stringify(list)); } catch { /* ignore */ }
}
function loadSessions(): Sessions {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(window.localStorage.getItem(SESSIONS_KEY) || "{}"); } catch { return {}; }
}
function saveSessions(s: Sessions) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

let creds: EssCredential[] = loadCreds();
let sessions: Sessions = loadSessions();

// SHA-256 → hex (Web Crypto). Async because subtle digest is async.
export async function hashPassword(password: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = new TextEncoder().encode(password);
    const out = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(out)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Fallback (very weak; never reached in browser)
  let h = 0;
  for (let i = 0; i < password.length; i++) { h = (h * 31 + password.charCodeAt(i)) | 0; }
  return `fallback:${h}`;
}

function token(empId: string) {
  const rnd = (typeof crypto !== "undefined" && crypto.getRandomValues)
    ? Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("")
    : Math.random().toString(36).slice(2);
  return `ess.${empId}.${rnd}`;
}

// ---------- Public store API ----------

export function useCredentials(): EssCredential[] {
  return useSyncExternalStore(subscribe, () => creds, () => []);
}

export function listCredentials() { return creds; }
export function getCredentialByEmail(email: string) {
  const e = email.trim().toLowerCase();
  return creds.find((c) => c.email === e);
}
export function getCredentialByEmp(empId: string) {
  return creds.find((c) => c.empId === empId);
}

export type UpsertInput = {
  empId: string;
  email: string;
  password: string;       // plaintext; hashed before save
  role?: EssRole;
  enabled?: boolean;
  mustReset?: boolean;
};

export async function upsertCredential(input: UpsertInput): Promise<EssCredential> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email address");
  if (!input.password || input.password.length < 6) throw new Error("Password must be at least 6 characters");
  const dup = creds.find((c) => c.email === email && c.empId !== input.empId);
  if (dup) throw new Error(`Email already used by ${dup.empId}`);
  const passwordHash = await hashPassword(input.password);
  const now = Date.now();
  const existing = creds.find((c) => c.empId === input.empId);
  let next: EssCredential;
  if (existing) {
    next = {
      ...existing,
      email,
      passwordHash,
      role: input.role ?? existing.role,
      enabled: input.enabled ?? existing.enabled,
      mustReset: input.mustReset ?? false,
      updatedAt: now,
    };
    creds = creds.map((c) => (c.empId === input.empId ? next : c));
  } else {
    next = {
      empId: input.empId,
      email,
      passwordHash,
      role: input.role ?? "employee",
      enabled: input.enabled ?? true,
      mustReset: input.mustReset ?? false,
      createdAt: now,
      updatedAt: now,
    };
    creds = [next, ...creds];
  }
  saveCreds(creds); notify();
  return next;
}

export function setEnabled(empId: string, enabled: boolean) {
  creds = creds.map((c) => (c.empId === empId ? { ...c, enabled, updatedAt: Date.now() } : c));
  saveCreds(creds); notify();
}

export function removeCredential(empId: string) {
  creds = creds.filter((c) => c.empId !== empId);
  // also drop any sessions
  for (const t of Object.keys(sessions)) {
    if (sessions[t].empId === empId) delete sessions[t];
  }
  saveCreds(creds); saveSessions(sessions); notify();
}

export function generateTempPassword(len = 10): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#";
  let out = "";
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const buf = new Uint8Array(len);
    crypto.getRandomValues(buf);
    for (let i = 0; i < len; i++) out += alphabet[buf[i] % alphabet.length];
  } else {
    for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

// ---------- Auth ----------

export async function signIn(email: string, password: string): Promise<{ token: string; empId: string }> {
  const cred = getCredentialByEmail(email);
  if (!cred) throw new Error("No account found for this email");
  if (!cred.enabled) throw new Error("This account has been disabled. Contact HR.");
  const hash = await hashPassword(password);
  if (hash !== cred.passwordHash) throw new Error("Incorrect password");
  const t = token(cred.empId);
  sessions[t] = { empId: cred.empId, issuedAt: Date.now() };
  saveSessions(sessions);
  creds = creds.map((c) => (c.empId === cred.empId ? { ...c, lastLoginAt: Date.now() } : c));
  saveCreds(creds); notify();
  return { token: t, empId: cred.empId };
}

export function resolveEmpFromToken(token: string | null): Employee | undefined {
  if (!token) return undefined;
  const s = sessions[token];
  if (!s) return undefined;
  return employees.find((e) => e.id === s.empId);
}

export function revokeToken(token: string) {
  if (sessions[token]) { delete sessions[token]; saveSessions(sessions); }
}

// ---------- Seed defaults so the prototype has at least one working login ----------
export async function ensureSeedCredentials() {
  if (creds.length > 0) return;
  // Seed Priya (CPO) as hr-admin and Vikram as manager with simple passwords.
  await upsertCredential({ empId: "EMP-1002", email: "priya.nair@oncloud.in", password: "oncloud123", role: "hr-admin" });
  await upsertCredential({ empId: "EMP-1024", email: "vikram.singh@oncloud.in", password: "oncloud123", role: "manager" });
  await upsertCredential({ empId: "EMP-1031", email: "anjali.reddy@oncloud.in", password: "oncloud123", role: "employee" });
}
