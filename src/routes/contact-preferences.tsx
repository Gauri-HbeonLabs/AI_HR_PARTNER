import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Send, History, Settings, Download, FileWarning } from "lucide-react";
import { CheckCircle2, Mail, Phone, ShieldCheck, AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { useCurrentActor } from "@/lib/currentActor";
import {
  EVENT_KEYS,
  EVENT_LABELS,
  FREQUENCY_LABELS,
  WEEKDAY_LABELS,
  emailSchema,
  phoneSchema,
  startVerification,
  confirmVerification,
  useContactPrefs,
  type ContactPrefs,
  type EventKey,
  type Frequency,
} from "@/lib/contactPrefsStore";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Bell } from "lucide-react";
import { useAlertLog, appendAlertLog, appendSettingsLog, exportAlertLogCsv, type LogEntry, type AlertStatus } from "@/lib/alertLogStore";
import { flushAllForActor, getPendingCount, nextScheduledFire, previewDigest } from "@/lib/dsrDigestStore";



export const Route = createFileRoute("/contact-preferences")({
  component: ContactPreferencesPage,
});

function ContactPreferencesPage() {
  const actor = useCurrentActor();
  const [prefs, setPrefs] = useContactPrefs(actor.id);
  const log = useAlertLog(actor.id);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Alerts"
        title="Contact preferences"
        description="Verify your email and phone, then choose which verification events trigger alerts for you."
      />

      <div className="grid gap-6 md:grid-cols-2">
        <ChannelCard
          channel="email"
          icon={<Mail className="h-4 w-4" />}
          actorId={actor.id}
          prefs={prefs}
          setPrefs={setPrefs}
        />
        <ChannelCard
          channel="sms"
          icon={<Phone className="h-4 w-4" />}
          actorId={actor.id}
          prefs={prefs}
          setPrefs={setPrefs}
        />
      </div>

      <FrequencyAndRoleCard actorId={actor.id} prefs={prefs} setPrefs={setPrefs} />
      <EventMatrix actorId={actor.id} prefs={prefs} setPrefs={setPrefs} />
      <ActivityLog entries={log} actorId={actor.id} actorName={actor.name} />
    </div>
  );
}

function ChannelCard({
  channel, icon, actorId, prefs, setPrefs,
}: {
  channel: "email" | "sms";
  icon: React.ReactNode;
  actorId: string;
  prefs: ContactPrefs;
  setPrefs: (p: ContactPrefs) => void;
}) {
  const isEmail = channel === "email";
  const value = isEmail ? prefs.email : prefs.phone;
  const verified = isEmail ? prefs.emailVerified : prefs.phoneVerified;
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [sentCode, setSentCode] = useState<string | null>(null);
  const [code, setCode] = useState("");

  const dirty = draft !== value;
  const label = isEmail ? "Email address" : "Phone number";
  const placeholder = isEmail ? "you@company.com" : "+14155550123";
  const helper = isEmail
    ? "Used for email alerts via Brevo."
    : "Used for SMS alerts via Twilio. Include country code.";

  const save = () => {
    const schema = isEmail ? emailSchema : phoneSchema;
    const result = schema.safeParse(draft);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Invalid value");
      return;
    }
    setError(null);
    const normalized = result.data;
    const next: ContactPrefs = isEmail
      ? { ...prefs, email: normalized, emailVerified: false }
      : { ...prefs, phone: normalized, phoneVerified: false };
    setPrefs(next);
    setDraft(normalized);
    setSentCode(null);
    setCode("");
    appendSettingsLog(
      actorId,
      `${isEmail ? "Email" : "Phone number"} updated`,
      `Changed to ${normalized}`,
    );
    toast.success(`${label} saved`);
  };

  const sendCode = () => {
    if (!value) {
      setError(`Save your ${label.toLowerCase()} first.`);
      return;
    }
    const c = startVerification(actorId, channel);
    setSentCode(c);
    setCode("");
    toast.message(`Verification code sent to ${value}`, {
      description: "Local-only demo: code is shown below.",
    });
  };

  const verify = () => {
    if (confirmVerification(actorId, channel, code)) {
      setSentCode(null);
      setCode("");
      appendSettingsLog(
        actorId,
        `${isEmail ? "Email" : "Phone number"} verified`,
        `Verification completed for ${value}`,
      );
      toast.success(`${label} verified`);
    } else {
      setError("Incorrect code. Try again.");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-base">
          <span className="inline-flex items-center gap-2">{icon} {isEmail ? "Email" : "SMS"}</span>
          {verified ? (
            <Badge variant="secondary" className="gap-1">
              <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Verified
            </Badge>
          ) : value ? (
            <Badge variant="outline" className="gap-1 text-amber-600 border-amber-500/40">
              <AlertCircle className="h-3 w-3" /> Unverified
            </Badge>
          ) : null}
        </CardTitle>
        <CardDescription>{helper}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${channel}-input`}>{label}</Label>
          <div className="flex gap-2">
            <Input
              id={`${channel}-input`}
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setError(null); }}
              placeholder={placeholder}
              type={isEmail ? "email" : "tel"}
              inputMode={isEmail ? "email" : "tel"}
            />
            <Button onClick={save} disabled={!dirty}>Save</Button>
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        <div className="border-t border-border pt-4 space-y-3">
          {!verified && (
            <div className="space-y-3">
              <Button variant="outline" size="sm" onClick={sendCode} disabled={!value || dirty}>
                <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                {sentCode ? "Resend code" : "Send verification code"}
              </Button>
              {sentCode && (
                <>
                  <p className="text-xs text-muted-foreground">
                    Demo code (local-only): <code className="font-mono text-foreground">{sentCode}</code>
                  </p>
                  <div className="flex gap-2">
                    <Input
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="6-digit code"
                      maxLength={6}
                      inputMode="numeric"
                    />
                    <Button onClick={verify} disabled={code.length !== 6}>Verify</Button>
                  </div>
                </>
              )}
            </div>
          )}
          {verified && dirty && (
            <p className="text-xs text-amber-600">Saving a new value will require re-verification.</p>
          )}
          <TestAlertButton channel={channel} value={value} verified={verified} dirty={dirty} actorId={actorId} />
        </div>
      </CardContent>
    </Card>
  );
}

function TestAlertButton({
  channel, value, verified, dirty, actorId,
}: { channel: "email" | "sms"; value: string; verified: boolean; dirty: boolean; actorId: string }) {
  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState<Date | null>(null);
  const label = channel === "email" ? "email" : "SMS";

  const send = async () => {
    setSending(true);
    // Simulate dispatch latency. Real impl will POST to the dispatch route
    // which fans out via Brevo (email) or Twilio (SMS).
    await new Promise((r) => setTimeout(r, 600));
    setSending(false);
    setSentAt(new Date());
    appendAlertLog(actorId, {
      actorId,
      channel,
      destination: value,
      event: "test_alert",
      status: "simulated",
      detail: `Local-only test ${label} sent to ${value}`,
    });
    toast.success(`Test ${label} sent to ${value}`, {
      description: "Local-only simulation until alert dispatch is wired.",
    });
  };

  const disabled = !value || dirty || !verified || sending;
  const reason = !value
    ? `Save your ${label === "email" ? "email" : "phone number"} first.`
    : dirty
    ? "Save your changes first."
    : !verified
    ? "Verify this channel to send a test alert."
    : null;

  return (
    <div className="space-y-1.5">
      <Button variant="secondary" size="sm" onClick={send} disabled={disabled}>
        <Send className="mr-1.5 h-3.5 w-3.5" />
        {sending ? "Sending…" : sentAt ? "Resend test alert" : "Send test alert"}
      </Button>
      {reason && <p className="text-xs text-muted-foreground">{reason}</p>}
      {sentAt && !reason && (
        <p className="text-xs text-muted-foreground">
          Last test sent {sentAt.toLocaleTimeString()}.
        </p>
      )}
    </div>
  );
}

function FrequencyAndRoleCard({
  actorId, prefs, setPrefs,
}: { actorId: string; prefs: ContactPrefs; setPrefs: (p: ContactPrefs) => void }) {
  const setFreq = (channel: "bell" | "email" | "sms", freq: Frequency) => {
    const next: ContactPrefs =
      channel === "bell" ? { ...prefs, bellFrequency: freq }
      : channel === "email" ? { ...prefs, emailFrequency: freq }
      : { ...prefs, smsFrequency: freq };
    setPrefs(next);
    appendSettingsLog(actorId, `${channel.toUpperCase()} frequency set to ${FREQUENCY_LABELS[freq]}`);
  };
  const setReviewer = (on: boolean) => {
    setPrefs({ ...prefs, isDsrReviewer: on });
    appendSettingsLog(actorId, `${on ? "Joined" : "Left"} DSR reviewer pool`);
  };

  const freqs: Frequency[] = ["instant", "hourly", "daily", "weekly", "off"];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Delivery cadence & role</CardTitle>
        <CardDescription>
          Choose how often each channel delivers alerts, and whether you receive DSR submissions for review.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {(["bell", "email", "sms"] as const).map((ch) => (
            <div key={ch} className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                {ch === "bell" ? "In-app bell" : ch === "email" ? "Email" : "SMS"}
              </Label>
              <Select
                value={ch === "bell" ? prefs.bellFrequency : ch === "email" ? prefs.emailFrequency : prefs.smsFrequency}
                onValueChange={(v) => setFreq(ch, v as Frequency)}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {freqs.map((f) => (
                    <SelectItem key={f} value={f}>{FREQUENCY_LABELS[f]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <DigestScheduleControls actorId={actorId} prefs={prefs} setPrefs={setPrefs} />


        <div className="flex items-start justify-between gap-4 rounded-md border border-border p-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium">DSR reviewer</p>
            <p className="text-xs text-muted-foreground">
              When on, you'll be alerted whenever any teammate submits a daily status report for review.
            </p>
          </div>
          <Switch checked={prefs.isDsrReviewer} onCheckedChange={setReviewer} aria-label="DSR reviewer" />
        </div>
        <DigestPendingPanel actorId={actorId} />
      </CardContent>
    </Card>
  );
}

function DigestScheduleControls({
  actorId, prefs, setPrefs,
}: { actorId: string; prefs: ContactPrefs; setPrefs: (p: ContactPrefs) => void }) {
  const hasDaily =
    prefs.bellFrequency === "daily" || prefs.emailFrequency === "daily" || prefs.smsFrequency === "daily";
  const hasWeekly =
    prefs.bellFrequency === "weekly" || prefs.emailFrequency === "weekly" || prefs.smsFrequency === "weekly";
  if (!hasDaily && !hasWeekly) return null;

  const tzOptions = useMemo(() => {
    const browser = typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC";
    const fallback = [
      "UTC", "Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo",
      "Europe/London", "Europe/Berlin", "Europe/Paris",
      "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
      "Australia/Sydney",
    ];
    type WithSupported = { supportedValuesOf?: (k: string) => string[] };
    const intl = Intl as unknown as WithSupported;
    const all = typeof intl.supportedValuesOf === "function"
      ? intl.supportedValuesOf("timeZone")
      : fallback;
    const set = new Set<string>([browser, prefs.digestTimezone, ...all]);
    return Array.from(set).filter(Boolean).sort();
  }, [prefs.digestTimezone]);

  const setField = <K extends keyof ContactPrefs>(k: K, v: ContactPrefs[K], log: string) => {
    setPrefs({ ...prefs, [k]: v });
    appendSettingsLog(actorId, log);
  };

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const fmtHour = (h: number) => {
    const d = new Date();
    d.setHours(h, 0, 0, 0);
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };

  return (
    <div className="rounded-md border border-border p-3 space-y-3">
      <div className="space-y-0.5">
        <p className="text-sm font-medium">Digest delivery schedule</p>
        <p className="text-xs text-muted-foreground">
          Daily and weekly digests are sent at the times below in your timezone.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-3">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Timezone</Label>
          <Select
            value={prefs.digestTimezone}
            onValueChange={(v) => setField("digestTimezone", v, `Digest timezone set to ${v}`)}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-72">
              {tzOptions.map((tz) => (
                <SelectItem key={tz} value={tz}>{tz}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {hasDaily && (
          <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Daily at</Label>
            <Select
              value={String(prefs.dailyDigestHour)}
              onValueChange={(v) =>
                setField("dailyDigestHour", Number(v), `Daily digest hour set to ${fmtHour(Number(v))}`)
              }
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-72">
                {hours.map((h) => (
                  <SelectItem key={h} value={String(h)}>{fmtHour(h)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {hasWeekly && (
          <>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Weekly on</Label>
              <Select
                value={String(prefs.weeklyDigestWeekday)}
                onValueChange={(v) =>
                  setField("weeklyDigestWeekday", Number(v), `Weekly digest day set to ${WEEKDAY_LABELS[Number(v)]}`)
                }
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(WEEKDAY_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Weekly at</Label>
              <Select
                value={String(prefs.weeklyDigestHour)}
                onValueChange={(v) =>
                  setField("weeklyDigestHour", Number(v), `Weekly digest hour set to ${fmtHour(Number(v))}`)
                }
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-72">
                  {hours.map((h) => (
                    <SelectItem key={h} value={String(h)}>{fmtHour(h)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
      </div>
      <DigestPreview actorId={actorId} prefs={prefs} hasDaily={hasDaily} hasWeekly={hasWeekly} />
    </div>
  );
}

function DigestPreview({
  actorId, prefs, hasDaily, hasWeekly,
}: { actorId: string; prefs: ContactPrefs; hasDaily: boolean; hasWeekly: boolean }) {
  const modes: Array<{ freq: Frequency; label: string }> = [];
  if (hasDaily) modes.push({ freq: "daily", label: "Daily" });
  if (hasWeekly) modes.push({ freq: "weekly", label: "Weekly" });

  const fmtNext = (ms: number) => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        timeZone: prefs.digestTimezone,
        weekday: "short", month: "short", day: "numeric",
        hour: "numeric", minute: "2-digit", timeZoneName: "short",
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleString();
    }
  };

  return (
    <div className="mt-2 space-y-2">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Preview</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {modes.map(({ freq, label }) => {
          const preview = previewDigest(actorId, "bell", freq);
          const next = nextScheduledFire(actorId, freq);
          return (
            <div key={freq} className="rounded-md border border-border bg-muted/30 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="secondary">{label} digest</Badge>
                {next && (
                  <span className="text-[11px] text-muted-foreground">
                    Next: {fmtNext(next)}
                  </span>
                )}
              </div>
              <p className="text-sm font-medium">{preview.title}</p>
              <pre className="whitespace-pre-wrap text-xs text-muted-foreground font-sans">
                {preview.body || "— no items —"}
              </pre>
              {preview.usingSample && (
                <p className="text-[11px] italic text-muted-foreground">
                  Sample preview — no real items are queued yet.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DigestPendingPanel({ actorId }: { actorId: string }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 5_000);
    return () => window.clearInterval(id);
  }, []);
  const channels: Array<{ ch: "bell" | "email" | "sms"; label: string }> = [
    { ch: "bell", label: "Bell" },
    { ch: "email", label: "Email" },
    { ch: "sms", label: "SMS" },
  ];
  const rows = channels.map((c) => ({ ...c, count: getPendingCount(actorId, c.ch) }));
  const total = rows.reduce((s, r) => s + r.count, 0);
  void tick;

  return (
    <div className="rounded-md border border-border p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">Pending digest items</p>
          <p className="text-xs text-muted-foreground">
            Alerts buffered for hourly, daily, or weekly delivery.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={total === 0}
          onClick={() => {
            const n = flushAllForActor(actorId);
            toast.success(n > 0 ? `Sent ${n} pending alert${n === 1 ? "" : "s"} now` : "Nothing pending");
            setTick((t) => t + 1);
          }}
        >
          Send digest now
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {rows.map((r) => (
          <Badge key={r.ch} variant={r.count > 0 ? "secondary" : "outline"}>
            {r.label}: {r.count}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function EventMatrix({
  actorId, prefs, setPrefs,
}: {
  actorId: string;
  prefs: ContactPrefs;
  setPrefs: (p: ContactPrefs) => void;
}) {
  const rows = useMemo(() => EVENT_KEYS, []);
  const toggle = (channel: "bell" | "email" | "sms", key: EventKey, on: boolean) => {
    const target =
      channel === "bell" ? prefs.bellEvents
      : channel === "email" ? prefs.emailEvents
      : prefs.smsEvents;
    const updated = { ...target, [key]: on };
    const next: ContactPrefs =
      channel === "bell" ? { ...prefs, bellEvents: updated }
      : channel === "email" ? { ...prefs, emailEvents: updated }
      : { ...prefs, smsEvents: updated };
    setPrefs(next);
    appendSettingsLog(
      actorId,
      `${on ? "Subscribed to" : "Unsubscribed from"} "${EVENT_LABELS[key]}" via ${channel.toUpperCase()}`,
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Event subscriptions</CardTitle>
        <CardDescription>
          Choose which events alert you on each channel. Email/SMS alerts only fire on verified channels.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-hidden rounded-md border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Event</th>
                <th className="px-4 py-2 text-center font-medium w-24">
                  <span className="inline-flex items-center gap-1"><Bell className="h-3 w-3" /> Bell</span>
                </th>
                <th className="px-4 py-2 text-center font-medium w-28">
                  Email {!prefs.emailVerified && <span className="text-amber-600 normal-case">(unverified)</span>}
                </th>
                <th className="px-4 py-2 text-center font-medium w-28">
                  SMS {!prefs.phoneVerified && <span className="text-amber-600 normal-case">(unverified)</span>}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((key) => (
                <tr key={key} className="border-t border-border">
                  <td className="px-4 py-3">{EVENT_LABELS[key]}</td>
                  <td className="px-4 py-3 text-center">
                    <Checkbox
                      checked={prefs.bellEvents[key]}
                      onCheckedChange={(c) => toggle("bell", key, c === true)}
                      aria-label={`Bell alert for ${EVENT_LABELS[key]}`}
                    />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Checkbox
                      checked={prefs.emailEvents[key]}
                      onCheckedChange={(c) => toggle("email", key, c === true)}
                      aria-label={`Email alert for ${EVENT_LABELS[key]}`}
                    />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Checkbox
                      checked={prefs.smsEvents[key]}
                      onCheckedChange={(c) => toggle("sms", key, c === true)}
                      aria-label={`SMS alert for ${EVENT_LABELS[key]}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function statusColor(status: AlertStatus | undefined): string {
  switch (status) {
    case "delivered":
      return "text-emerald-600 bg-emerald-50 border-emerald-200";
    case "simulated":
      return "text-blue-600 bg-blue-50 border-blue-200";
    case "queued":
      return "text-amber-600 bg-amber-50 border-amber-200";
    case "failed":
      return "text-red-600 bg-red-50 border-red-200";
    default:
      return "text-muted-foreground bg-muted border-border";
  }
}

function ActivityLog({ entries, actorId, actorName }: { entries: LogEntry[]; actorId: string; actorName: string }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const THRESHOLD = 100;

  const handleExportClick = () => {
    if (entries.length > THRESHOLD) {
      setConfirmOpen(true);
    } else {
      exportAlertLogCsv(actorId, actorName);
      toast.success("Audit log exported");
    }
  };

  const confirmExport = () => {
    setConfirmOpen(false);
    exportAlertLogCsv(actorId, actorName);
    toast.success("Audit log exported");
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />
            Alert activity log
          </CardTitle>
          <CardDescription className="flex items-center justify-between">
            <span>A record of every test alert, settings change, and its outcome.</span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportClick}
              disabled={entries.length === 0}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export CSV
            </Button>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity yet. Send a test alert or change settings to see it here.</p>
          ) : (
            <ScrollArea className="h-72 rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground sticky top-0">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Time</th>
                    <th className="px-4 py-2 text-left font-medium">Type</th>
                    <th className="px-4 py-2 text-left font-medium">Details</th>
                    <th className="px-4 py-2 text-left font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-t border-border">
                      <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2">
                        {entry.type === "settings" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                            <Settings className="h-3 w-3" /> Settings
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                            <Send className="h-3 w-3" /> Alert
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        {entry.type === "settings" ? (
                          <span className="text-sm">{entry.change}</span>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="text-sm">{entry.event}</div>
                            <div className="text-xs text-muted-foreground capitalize">{entry.channel} · {entry.destination}</div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        {entry.type === "alert" ? (
                          <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${statusColor(entry.status)}`}>
                            {entry.status}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium text-muted-foreground bg-muted border-border">
                            Applied
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="inline-flex items-center gap-2">
              <FileWarning className="h-5 w-5 text-amber-500" />
              Large export
            </AlertDialogTitle>
            <AlertDialogDescription>
              This audit log contains {entries.length} entries. Downloading a large CSV may take a moment and could be unwieldy in spreadsheet apps. Do you want to continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmOpen(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmExport}>Export anyway</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
