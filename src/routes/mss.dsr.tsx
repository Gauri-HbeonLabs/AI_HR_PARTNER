import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ArrowLeft, CheckCircle2, XCircle, ClipboardList, Clock, Filter,
  History, Loader2, MessageSquareText, RefreshCw, ShieldCheck, Users,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentActor } from "@/lib/currentActor";
import {
  essApi, type DsrAuditEntry, type DsrEntry, type DsrReviewStatus,
} from "@/lib/essApi";

export const Route = createFileRoute("/mss/dsr")({
  head: () => ({
    meta: [
      { title: "DSR review · OnCloud HCM" },
      { name: "description", content: "Manager review queue for daily status reports — approve or reject your team's submissions." },
    ],
  }),
  component: MssDsrReview,
});

type ReviewableDsr = DsrEntry & { employeeName: string; employeeRole: string };
type FilterKey = "pending" | "approved" | "rejected" | "all";

function MssDsrReview() {
  const me = useCurrentActor();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<FilterKey>("pending");

  const teamQ = useQuery({
    queryKey: ["mss", "dsr-team", me.name],
    queryFn: () => essApi.dsrTeam(me.name, { perEmployee: 14 }),
  });

  const reviewMut = useMutation({
    mutationFn: (v: { id: string; decision: Exclude<DsrReviewStatus, "pending">; note?: string }) =>
      essApi.reviewDsr(v.id, v.decision, me.name, v.note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["mss", "dsr-team"] });
      qc.invalidateQueries({ queryKey: ["ess", "dsr", "history"] });
      qc.invalidateQueries({ queryKey: ["ess", "dsr", "today"] });
    },
  });

  const reports: ReviewableDsr[] = teamQ.data?.reports ?? [];
  const team = teamQ.data?.team ?? [];
  const audit: readonly DsrAuditEntry[] = teamQ.data?.audit ?? [];
  const employeeById = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of team) map.set(t.id, t.name);
    return map;
  }, [team]);

  const counts = useMemo(() => ({
    pending: reports.filter((r) => r.status === "pending").length,
    approved: reports.filter((r) => r.status === "approved").length,
    rejected: reports.filter((r) => r.status === "rejected").length,
    all: reports.length,
  }), [reports]);

  const visible = reports.filter((r) => filter === "all" ? true : r.status === filter);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manager review · daily status"
        title="DSR review queue"
        description={`Approve or reject your team's daily status reports. You're reviewing as ${me.name}.`}
        actions={
          <Link
            to="/mss"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:border-ai/50 hover:text-ai"
          >
            <ArrowLeft className="h-4 w-4" /> Back to MSS
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryTile icon={<Users className="h-4 w-4" />} label="Direct reports" value={team.length} tone="ai" />
        <SummaryTile icon={<Clock className="h-4 w-4" />} label="Pending" value={counts.pending} tone="warning" />
        <SummaryTile icon={<CheckCircle2 className="h-4 w-4" />} label="Approved" value={counts.approved} tone="success" />
        <SummaryTile icon={<XCircle className="h-4 w-4" />} label="Rejected" value={counts.rejected} tone="destructive" />
      </div>

      <section className="rounded-2xl border border-border bg-card shadow-card">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-ai" />
            <h2 className="font-display text-base font-semibold">Submitted reports</h2>
          </div>
          <div className="flex items-center gap-1">
            <Filter className="mr-1 h-3.5 w-3.5 text-muted-foreground" />
            {(["pending", "approved", "rejected", "all"] as FilterKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={
                  "rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors " +
                  (filter === k
                    ? "bg-ai/15 text-ai"
                    : "text-muted-foreground hover:text-foreground")
                }
              >
                {k} <span className="ml-1 font-mono tabular-nums text-[10px] text-muted-foreground">({counts[k]})</span>
              </button>
            ))}
          </div>
        </header>

        {teamQ.isLoading ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full" />)}
          </div>
        ) : team.length === 0 ? (
          <EmptyState
            title="No direct reports"
            body={`No employees currently list ${me.name} as their manager. Switch actor (top-right) to a supervisor like Vikram Singh to see this queue populated.`}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title={`No ${filter === "all" ? "" : filter + " "}DSRs`}
            body="When your reports file their daily status, entries will appear here for review."
          />
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((r) => (
              <ReviewRow
                key={r.id}
                dsr={r}
                pending={reviewMut.isPending && reviewMut.variables?.id === r.id}
                onDecision={(decision, note) => reviewMut.mutate({ id: r.id, decision, note })}
              />
            ))}
          </ul>
        )}
      </section>

      <AuditLogSection audit={audit} employeeById={employeeById} loading={teamQ.isLoading} />

      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <ShieldCheck className="h-3 w-3 text-ai" />
        Every approval, rejection and resubmission is recorded in the audit trail above with actor, timestamp and note.
      </p>
    </div>
  );
}

function ReviewRow({
  dsr, pending, onDecision,
}: {
  dsr: ReviewableDsr;
  pending: boolean;
  onDecision: (decision: Exclude<DsrReviewStatus, "pending">, note?: string) => void;
}) {
  const [open, setOpen] = useState(dsr.status === "pending");
  const [note, setNote] = useState(dsr.reviewNote ?? "");
  const dateLabel = new Date(dsr.date + "T00:00:00").toLocaleDateString(undefined, {
    weekday: "short", month: "short", day: "numeric",
  });

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-ai text-[11px] font-semibold text-white">
          {dsr.employeeName.split(" ").map((p) => p[0]).slice(0, 2).join("")}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{dsr.employeeName}</span>
            <span className="font-mono text-[11px] text-muted-foreground">{dsr.empId}</span>
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {dsr.employeeRole} · {dateLabel} · {dsr.tasks.length} task{dsr.tasks.length === 1 ? "" : "s"} · {dsr.totalHours}h
          </div>
        </div>
        <StatusBadge status={dsr.status} />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-xs font-medium text-ai hover:underline"
        >
          {open ? "Hide" : "Details"}
        </button>
      </div>

      {open && (
        <div className="mt-3 grid gap-4 rounded-md border border-border bg-background/40 p-3 text-xs md:grid-cols-[1.4fr_1fr]">
          <div className="space-y-2">
            <ul className="space-y-1">
              {dsr.tasks.map((t, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3">
                  <span>{t.title}</span>
                  <span className="font-mono tabular-nums text-muted-foreground">{t.hours}h</span>
                </li>
              ))}
            </ul>
            {dsr.blockers && (
              <p><span className="font-semibold text-foreground">Blockers: </span>{dsr.blockers}</p>
            )}
            {dsr.tomorrow && (
              <p><span className="font-semibold text-foreground">Tomorrow: </span>{dsr.tomorrow}</p>
            )}
            <p className="text-[10px] text-muted-foreground">
              Submitted {new Date(dsr.submittedAt).toLocaleString()}
            </p>
            {dsr.reviewedAt && (
              <p className="text-[10px] text-muted-foreground">
                Last reviewed by {dsr.reviewedBy ?? "—"} on {new Date(dsr.reviewedAt).toLocaleString()}
                {dsr.reviewNote ? ` · "${dsr.reviewNote}"` : ""}
              </p>
            )}
            <DsrAuditTimeline audit={dsr.audit ?? []} />
          </div>

          <div className="space-y-2">
            <label className="block">
              <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <MessageSquareText className="h-3 w-3" /> Note to employee (optional)
              </span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Add context for your decision…"
                className="mt-1 w-full rounded-md border border-border bg-background p-2 text-xs outline-none focus:border-ai/60"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => onDecision("approved", note)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-success/20 px-3 text-xs font-medium text-success-foreground hover:bg-success/30 disabled:opacity-60"
              >
                {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Approve
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => onDecision("rejected", note)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium text-muted-foreground hover:border-destructive/60 hover:text-destructive disabled:opacity-60"
              >
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function StatusBadge({ status }: { status: DsrReviewStatus }) {
  const map: Record<DsrReviewStatus, string> = {
    pending: "bg-warning/15 text-warning-foreground",
    approved: "bg-success/15 text-success-foreground",
    rejected: "bg-destructive/10 text-destructive",
  };
  return (
    <span className={"rounded-full px-2 py-0.5 text-[10px] font-medium capitalize " + map[status]}>
      {status}
    </span>
  );
}

function SummaryTile({
  icon, label, value, tone,
}: { icon: React.ReactNode; label: string; value: number; tone: "ai" | "warning" | "success" | "destructive" }) {
  const map = {
    ai: "text-ai bg-ai/10",
    warning: "text-warning-foreground bg-warning/15",
    success: "text-success-foreground bg-success/15",
    destructive: "text-destructive bg-destructive/10",
  } as const;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-card">
      <div className={"grid h-9 w-9 place-items-center rounded-lg " + map[tone]}>{icon}</div>
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="font-display text-xl tabular-nums">{value}</div>
      </div>
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="px-5 py-12 text-center">
      <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-secondary text-muted-foreground">
        <ClipboardList className="h-5 w-5" />
      </div>
      <div className="mt-3 text-sm font-medium">{title}</div>
      <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">{body}</p>
    </div>
  );
}

function actionLabel(action: DsrAuditEntry["action"]): string {
  switch (action) {
    case "submitted": return "Submitted";
    case "resubmitted": return "Resubmitted";
    case "approved": return "Approved";
    case "rejected": return "Rejected";
  }
}

function actionTone(action: DsrAuditEntry["action"]): string {
  switch (action) {
    case "approved": return "bg-success/15 text-success-foreground";
    case "rejected": return "bg-destructive/10 text-destructive";
    case "resubmitted": return "bg-ai/10 text-ai";
    case "submitted":
    default: return "bg-secondary text-muted-foreground";
  }
}

function ActionIcon({ action }: { action: DsrAuditEntry["action"] }) {
  if (action === "approved") return <CheckCircle2 className="h-3 w-3" />;
  if (action === "rejected") return <XCircle className="h-3 w-3" />;
  if (action === "resubmitted") return <RefreshCw className="h-3 w-3" />;
  return <ClipboardList className="h-3 w-3" />;
}

function DsrAuditTimeline({ audit }: { audit: readonly DsrAuditEntry[] }) {
  if (audit.length === 0) return null;
  const ordered = [...audit].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="mt-2 border-t border-border pt-2">
      <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <History className="h-3 w-3" /> Audit trail
      </div>
      <ol className="space-y-1.5">
        {ordered.map((a) => (
          <li key={a.id} className="flex items-start gap-2">
            <span className={"mt-0.5 inline-flex h-4 items-center gap-1 rounded-full px-1.5 text-[9px] font-semibold uppercase tracking-wider " + actionTone(a.action)}>
              <ActionIcon action={a.action} /> {actionLabel(a.action)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[11px]">
                <span className="font-medium text-foreground">{a.actor}</span>
                <span className="text-muted-foreground"> · {new Date(a.at).toLocaleString()}</span>
              </div>
              {a.note && (
                <div className="text-[11px] text-muted-foreground">"{a.note}"</div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function AuditLogSection({
  audit, employeeById, loading,
}: { audit: readonly DsrAuditEntry[]; employeeById: Map<string, string>; loading: boolean }) {
  return (
    <section className="rounded-2xl border border-border bg-card shadow-card">
      <header className="flex items-center justify-between border-b border-border px-5 py-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-ai" />
          <h2 className="font-display text-base font-semibold">Review activity log</h2>
        </div>
        <span className="text-xs text-muted-foreground">
          {audit.length} event{audit.length === 1 ? "" : "s"}
        </span>
      </header>
      {loading ? (
        <div className="space-y-2 p-5">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
        </div>
      ) : audit.length === 0 ? (
        <EmptyState
          title="No activity yet"
          body="Review actions you take above will be recorded here with actor, timestamp and note."
        />
      ) : (
        <ol className="divide-y divide-border">
          {audit.map((a) => (
            <li key={a.id} className="grid grid-cols-[auto_1fr_auto] items-start gap-3 px-5 py-3 text-xs">
              <span className={"mt-0.5 inline-flex h-5 items-center gap-1 rounded-full px-2 text-[10px] font-semibold uppercase tracking-wider " + actionTone(a.action)}>
                <ActionIcon action={a.action} /> {actionLabel(a.action)}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium">
                  {employeeById.get(a.empId) ?? a.empId}
                  <span className="ml-1 font-mono text-[10px] text-muted-foreground">{a.dsrId}</span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  by <span className="text-foreground">{a.actor}</span>
                  {a.previousStatus ? ` · was ${a.previousStatus}` : ""}
                  {a.note ? ` · "${a.note}"` : ""}
                </div>
              </div>
              <span className="whitespace-nowrap text-right font-mono text-[10px] text-muted-foreground">
                {new Date(a.at).toLocaleString()}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

