// DSR alert dispatcher — fans an event out to bell / email / SMS based on
// each recipient's per-actor contact preferences. Recipients whose channel
// frequency is hourly/daily/weekly receive the alert as a queued digest
// item instead of an immediate delivery.

import { getActors } from "./currentActor";
import { getContactPrefs, shouldDeliver, getFrequency, type EventKey, type Channel } from "./contactPrefsStore";
import { pushNotification, type NotificationKind } from "./notificationsStore";
import { appendAlertLog } from "./alertLogStore";
import { enqueueDigest } from "./dsrDigestStore";

export type DsrEventKind = "dsr_submitted" | "dsr_approved" | "dsr_rejected";

export type DsrAlertPayload = {
  kind: DsrEventKind;
  title: string;
  body: string;
  entryId: string;
  teammateName: string;
  localDate: string;
};

function dsrEventKey(kind: DsrEventKind): EventKey { return kind; }

function resolveRecipients(payload: DsrAlertPayload): string[] {
  const actors = getActors();
  const reviewers = actors
    .filter((a) => !a.disabled && getContactPrefs(a.id).isDsrReviewer)
    .map((a) => a.id);
  const teammate = actors.find(
    (a) => !a.disabled && a.name.trim().toLowerCase() === payload.teammateName.trim().toLowerCase(),
  );
  const set = new Set<string>(reviewers);
  if (payload.kind !== "dsr_submitted" && teammate) set.add(teammate.id);
  return Array.from(set);
}

function deliverOrQueue(
  actorId: string,
  channel: Channel,
  key: EventKey,
  payload: DsrAlertPayload,
) {
  if (!shouldDeliver(actorId, channel, key)) return;
  const freq = getFrequency(actorId, channel);
  if (freq !== "instant") {
    enqueueDigest(actorId, channel, {
      kind: payload.kind as NotificationKind,
      title: payload.title,
      body: payload.body,
      assignmentId: payload.entryId,
    });
    return;
  }
  if (channel === "bell") {
    pushNotification({
      kind: payload.kind as NotificationKind,
      title: payload.title,
      body: payload.body,
      assignmentId: payload.entryId,
      audience: [actorId],
      dedupeKey: `${payload.entryId}:${payload.kind}:${actorId}`,
    });
  } else {
    const prefs = getContactPrefs(actorId);
    appendAlertLog(actorId, {
      actorId,
      channel,
      destination: channel === "email" ? prefs.email : prefs.phone,
      event: payload.kind,
      status: "simulated",
      detail: `${payload.title} — ${payload.body}`,
    });
  }
}

/** Dispatch a DSR alert. Returns the resolved recipient set. */
export function dispatchDsrAlert(payload: DsrAlertPayload): string[] {
  const recipients = resolveRecipients(payload);
  const key = dsrEventKey(payload.kind);
  for (const id of recipients) {
    deliverOrQueue(id, "bell", key, payload);
    deliverOrQueue(id, "email", key, payload);
    deliverOrQueue(id, "sms", key, payload);
  }
  return recipients;
}
