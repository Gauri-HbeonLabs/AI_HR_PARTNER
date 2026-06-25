// Per-actor contact preferences for alert events.
// Stored in localStorage; verification is simulated via a 6-digit code
// captured locally (no external send). The shape mirrors what a server
// dispatcher would consume so wiring real email/SMS later is trivial.

import { useEffect, useState } from "react";
import { z } from "zod";

export type EventKey =
  | "ai_submission_pending"
  | "verification_approved"
  | "verification_rejected"
  | "dsr_submitted"
  | "dsr_approved"
  | "dsr_rejected";

export const EVENT_LABELS: Record<EventKey, string> = {
  ai_submission_pending: "AI submission pending verification",
  verification_approved: "Verification approved",
  verification_rejected: "Verification rejected",
  dsr_submitted: "DSR draft submitted",
  dsr_approved: "DSR approved",
  dsr_rejected: "DSR sent back for changes",
};

export type Channel = "bell" | "email" | "sms";
export type Frequency = "instant" | "hourly" | "daily" | "weekly" | "off";

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  instant: "Instant",
  hourly: "Hourly digest",
  daily: "Daily digest",
  weekly: "Weekly digest",
  off: "Off",
};

export type ChannelPrefs = Readonly<Record<EventKey, boolean>>;

export type ContactPrefs = {
  email: string;
  emailVerified: boolean;
  phone: string;
  phoneVerified: boolean;
  bellEvents: ChannelPrefs;
  emailEvents: ChannelPrefs;
  smsEvents: ChannelPrefs;
  bellFrequency: Frequency;
  emailFrequency: Frequency;
  smsFrequency: Frequency;
  isDsrReviewer: boolean;
  /** IANA timezone used for daily/weekly digest scheduling. */
  digestTimezone: string;
  /** Local hour (0–23) at which daily digests should be delivered. */
  dailyDigestHour: number;
  /** Day-of-week (0=Sun … 6=Sat) for weekly digests. */
  weeklyDigestWeekday: number;
  /** Local hour (0–23) for weekly digests. */
  weeklyDigestHour: number;
};

const DEFAULT_EVENTS_ON: ChannelPrefs = {
  ai_submission_pending: true,
  verification_approved: true,
  verification_rejected: true,
  dsr_submitted: true,
  dsr_approved: true,
  dsr_rejected: true,
};

const DEFAULT_SMS: ChannelPrefs = {
  ...DEFAULT_EVENTS_ON,
  ai_submission_pending: false,
  dsr_submitted: false,
  dsr_approved: false,
};

const DEFAULT_TZ =
  typeof Intl !== "undefined"
    ? Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"
    : "Asia/Kolkata";

const DEFAULTS: ContactPrefs = {
  email: "",
  emailVerified: false,
  phone: "",
  phoneVerified: false,
  bellEvents: DEFAULT_EVENTS_ON,
  emailEvents: DEFAULT_EVENTS_ON,
  smsEvents: DEFAULT_SMS,
  bellFrequency: "instant",
  emailFrequency: "instant",
  smsFrequency: "instant",
  isDsrReviewer: false,
  digestTimezone: DEFAULT_TZ,
  dailyDigestHour: 9,
  weeklyDigestWeekday: 1, // Monday
  weeklyDigestHour: 9,
};

export const WEEKDAY_LABELS: Readonly<Record<number, string>> = {
  0: "Sunday",
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
};

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email").max(254);
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{6,14}$/, "Use E.164 format, e.g. +14155550123");

const KEY = (actorId: string) => `oncloud:contact-prefs:v1:${actorId}`;
const CHANNEL = "oncloud:contact-prefs:change";

function read(actorId: string): ContactPrefs {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(KEY(actorId));
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<ContactPrefs>;
    return {
      ...DEFAULTS,
      ...parsed,
      bellEvents: { ...DEFAULT_EVENTS_ON, ...(parsed.bellEvents ?? {}) },
      emailEvents: { ...DEFAULT_EVENTS_ON, ...(parsed.emailEvents ?? {}) },
      smsEvents: { ...DEFAULT_SMS, ...(parsed.smsEvents ?? {}) },
    };
  } catch {
    return DEFAULTS;
  }
}

function write(actorId: string, prefs: ContactPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY(actorId), JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(CHANNEL, { detail: actorId }));
  } catch {
    /* ignore */
  }
}

export function getContactPrefs(actorId: string): ContactPrefs {
  return read(actorId);
}

export function saveContactPrefs(actorId: string, prefs: ContactPrefs) {
  write(actorId, prefs);
}

/**
 * Returns true if the actor has subscribed to receive `key` on `channel`.
 * Verified-channel check is skipped for the bell (always available).
 */
export function shouldDeliver(actorId: string, channel: Channel, key: EventKey): boolean {
  const p = read(actorId);
  if (channel === "bell") {
    return p.bellFrequency !== "off" && p.bellEvents[key] === true;
  }
  if (channel === "email") {
    return p.emailFrequency !== "off" && p.emailVerified && p.emailEvents[key] === true;
  }
  return p.smsFrequency !== "off" && p.phoneVerified && p.smsEvents[key] === true;
}

export function getFrequency(actorId: string, channel: Channel): Frequency {
  const p = read(actorId);
  if (channel === "bell") return p.bellFrequency;
  if (channel === "email") return p.emailFrequency;
  return p.smsFrequency;
}

// Simulated verification codes. In a real impl this is sent via Brevo/Twilio.
const CODE_KEY = (actorId: string, channel: "email" | "sms") =>
  `oncloud:contact-prefs:code:${actorId}:${channel}`;

export function startVerification(actorId: string, channel: "email" | "sms"): string {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem(CODE_KEY(actorId, channel), code);
  }
  return code;
}

export function confirmVerification(
  actorId: string,
  channel: "email" | "sms",
  code: string,
): boolean {
  if (typeof window === "undefined") return false;
  const expected = window.sessionStorage.getItem(CODE_KEY(actorId, channel));
  if (!expected || expected !== code.trim()) return false;
  const prefs = read(actorId);
  const next: ContactPrefs =
    channel === "email"
      ? { ...prefs, emailVerified: true }
      : { ...prefs, phoneVerified: true };
  write(actorId, next);
  window.sessionStorage.removeItem(CODE_KEY(actorId, channel));
  return true;
}

export function useContactPrefs(actorId: string) {
  const [prefs, setPrefs] = useState<ContactPrefs>(() => read(actorId));
  useEffect(() => {
    setPrefs(read(actorId));
    const onChange = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id === actorId) setPrefs(read(actorId));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY(actorId)) setPrefs(read(actorId));
    };
    window.addEventListener(CHANNEL, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANNEL, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [actorId]);
  return [prefs, (next: ContactPrefs) => { setPrefs(next); write(actorId, next); }] as const;
}

export const EVENT_KEYS: EventKey[] = [
  "ai_submission_pending",
  "verification_approved",
  "verification_rejected",
  "dsr_submitted",
  "dsr_approved",
  "dsr_rejected",
];

export const DSR_EVENT_KEYS: EventKey[] = ["dsr_submitted", "dsr_approved", "dsr_rejected"];
