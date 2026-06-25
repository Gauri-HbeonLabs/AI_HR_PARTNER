import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertTriangle, Bot, CheckCircle2, ChevronDown, ChevronRight, ClipboardList,
  FolderKanban, ShieldAlert, User, XCircle,
} from "lucide-react";
import {
  type Assignment, listAssignments, reviewAssignment,
} from "@/lib/agenticStore";
import { useCurrentActor } from "@/lib/currentActor";

export const Route = createFileRoute("/agentic/projects")({
  head: () => ({
    meta: [
      { title: "Agentic project board · OnCloud HCM" },
      { name: "description", content: "Chronological view of every AI and human assignment grouped by project, with pending verification highlighted." },
    ],
  }),
  component: AgenticProjectBoard,
});

const STATUS_TONE: Record<Assignment["status"], string> = {
  open: "bg-muted text-foreground",
  in_progress: "bg-ai/15 text-ai",
  submitted: "bg-warning/15 text-warning",
  verified: "bg-success/15 text-success",
  rejected: "bg-destructive/15 text-destructive",
};

const STATUS_LABEL: Record<Assignment["status"], string> = {
  open: "Open",
  in_progress: "In progress",
  submitted: "Pending verification",
  verified: "Verified",
  rejected: "Rejected — rework",
};

// Chronological key — uses last activity (review > submit > create) so the
// most recently touched row floats to the top of each project lane.
function lastActivity(a: Assignment): string {
  return a.reviewedAt ?? a.submittedAt ?? a.createdAt;
}

function AgenticProjectBoard() {
  const actor = useCurrentActor();
  const [, force] = useState(0);
  const rerender = () => force((n) => n + 1);
  // Re-read after mount so client-side localStorage data replaces empty SSR snapshot.
  useEffect(() => { rerender(); }, []);
  const all = listAssignments();

  const groups = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const a of all) {
      const key = (a.project?.trim() || "Unassigned").trim();
      const list = map.get(key) ?? [];
      list.push(a);
      map.set(key, list);
    }
    // Sort each lane chronologically (newest activity first).
    for (const [, list] of map) {
      list.sort((x, y) => lastActivity(y).localeCompare(lastActivity(x)));
    }
    // Sort projects: those with pending verifications first, then by most recent activity.
    return Array.from(map.entries()).sort(([, ax], [, bx]) => {
      const aPending = ax.filter((r) => r.status === "submitted").length;
      const bPending = bx.filter((r) => r.status === "submitted").length;
      if (aPending !== bPending) return bPending - aPending;
      return lastActivity(bx[0]).localeCompare(lastActivity(ax[0]));
    });
  }, [all]);

  const pendingCount = all.filter((a) => a.status === "submitted").length;
  const totalAi = all.filter((a) => a.assigneeKind === "agent").length;
  const totalHuman = all.filter((a) => a.assigneeKind === "human").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Project board · Live"
        title="Agentic project board"
        description="Every assignment — human and AI — laid out chronologically per project. Pending human verification is pulled to the top so nothing slips."
      />

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat icon={FolderKanban} label="Projects" value={groups.length} />
        <Stat icon={ShieldAlert} label="Pending verification" value={pendingCount} tone={pendingCount > 0 ? "warning" : "muted"} />
        <Stat icon={Bot} label="AI assignments" value={totalAi} />
        <Stat icon={User} label="Human assignments" value={totalHuman} />
      </div>

      {pendingCount > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/5 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 text-warning" />
          <div>
            <div className="font-semibold text-warning">{pendingCount} item{pendingCount === 1 ? "" : "s"} awaiting human verification</div>
            <div className="text-xs text-muted-foreground">Verify or reject directly from any project lane below — the timeline marks them with a pulsing border.</div>
          </div>
        </div>
      )}

      {groups.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-card/40 p-10 text-center text-sm text-muted-foreground">
          No assignments yet. Create one from the Workforce tab.
        </div>
      )}

      <div className="space-y-5">
        {groups.map(([project, rows]) => (
          <ProjectLane key={project} project={project} rows={rows} reviewer={actor.name} onChanged={rerender} />
        ))}
      </div>
    </div>
  );
}

function Stat({
  icon: Icon, label, value, tone = "default",
}: { icon: typeof Bot; label: string; value: number; tone?: "default" | "warning" | "muted" }) {
  const tones = {
    default: "border-border bg-card",
    warning: "border-warning/40 bg-warning/5",
    muted: "border-border bg-card opacity-80",
  } as const;
  return (
    <div className={`rounded-2xl border ${tones[tone]} p-4 shadow-card`}>
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function ProjectLane({
  project, rows, reviewer, onChanged,
}: { project: string; rows: Assignment[]; reviewer: string; onChanged: () => void }) {
  const pending = rows.filter((r) => r.status === "submitted").length;
  const aiCount = rows.filter((r) => r.assigneeKind === "agent").length;
  const humanCount = rows.filter((r) => r.assigneeKind === "human").length;

  return (
    <section className="rounded-2xl border border-border bg-card shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="flex items-center gap-2">
          <FolderKanban className="h-4 w-4 text-primary" />
          <h3 className="font-display text-base font-semibold">{project}</h3>
          <span className="text-xs text-muted-foreground">· {rows.length} item{rows.length === 1 ? "" : "s"}</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {pending > 0 && (
            <Badge className="bg-warning/20 text-warning">
              <ShieldAlert className="mr-1 h-3 w-3" /> {pending} pending
            </Badge>
          )}
          <Badge variant="secondary"><Bot className="mr-1 h-3 w-3" />{aiCount} AI</Badge>
          <Badge variant="secondary"><User className="mr-1 h-3 w-3" />{humanCount} human</Badge>
        </div>
      </header>

      <ol className="relative space-y-3 py-4 pl-10 pr-5">
        <span className="absolute left-5 top-4 bottom-4 w-px bg-border" aria-hidden />
        {rows.map((r) => (
          <TimelineItem key={r.id} item={r} reviewer={reviewer} onChanged={onChanged} />
        ))}
      </ol>
    </section>
  );
}

function TimelineItem({
  item, reviewer, onChanged,
}: { item: Assignment; reviewer: string; onChanged: () => void }) {
  const [expanded, setExpanded] = useState(item.status === "submitted");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const pending = item.status === "submitted";
  const isAgent = item.assigneeKind === "agent";

  return (
    <li className="relative">
      {/* node */}
      <span
        className={`absolute -left-[26px] top-2 grid h-5 w-5 place-items-center rounded-full border-2 ${
          pending
            ? "border-warning bg-warning/15 text-warning animate-pulse"
            : item.status === "verified"
              ? "border-success bg-success/15 text-success"
              : item.status === "rejected"
                ? "border-destructive bg-destructive/15 text-destructive"
                : "border-border bg-card text-muted-foreground"
        }`}
      >
        {isAgent ? <Bot className="h-3 w-3" /> : <User className="h-3 w-3" />}
      </span>

      <div
        className={`rounded-lg border p-3 transition ${
          pending
            ? "border-warning/50 bg-warning/5 shadow-[0_0_0_2px_rgba(234,179,8,0.08)]"
            : "border-border bg-secondary/30"
        }`}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-start justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={STATUS_TONE[item.status]}>{STATUS_LABEL[item.status]}</Badge>
              <span className="text-xs text-muted-foreground">
                {isAgent ? "🤖" : "👤"} {item.assigneeName}
              </span>
            </div>
            <h4 className="mt-1 truncate font-display text-sm font-semibold">{item.title}</h4>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              last update {new Date(lastActivity(item)).toLocaleString()}
            </p>
          </div>
          {expanded ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
        </button>

        {expanded && (
          <div className="mt-3 space-y-3 text-xs">
            {item.brief && (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Brief</div>
                <p className="mt-0.5">{item.brief}</p>
              </div>
            )}

            <TimelineFacts item={item} />

            {item.result && (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Submitted result</div>
                <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-card p-2">{item.result}</pre>
              </div>
            )}

            {item.reviewerNote && (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Reviewer note</div>
                <p className="mt-0.5">{item.reviewerNote}</p>
              </div>
            )}

            {pending && (
              <div className="rounded-md border border-warning/40 bg-card p-2">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-warning">
                  <ShieldAlert className="h-3 w-3" /> Pending your verification
                </div>
                <div className="grid gap-2 md:grid-cols-[1fr_auto_auto]">
                  <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reviewer note (required to reject)" />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      try {
                        if (!note.trim()) { setError("Add a reviewer note before rejecting"); return; }
                        reviewAssignment(item.id, "rejected", reviewer, note);
                        setError(null); onChanged();
                      } catch (e) { setError(e instanceof Error ? e.message : "Could not reject"); }
                    }}
                  >
                    <XCircle className="mr-1.5 h-4 w-4 text-destructive" /> Reject
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      try {
                        reviewAssignment(item.id, "verified", reviewer, note);
                        setError(null); onChanged();
                      } catch (e) { setError(e instanceof Error ? e.message : "Could not verify"); }
                    }}
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" /> Verify
                  </Button>
                </div>
                {error && <p className="mt-1 text-[11px] text-destructive">{error}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function TimelineFacts({ item }: { item: Assignment }) {
  const events: Array<{ at: string; label: string; who?: string }> = [
    { at: item.createdAt, label: "Assigned", who: item.createdBy },
  ];
  if (item.submittedAt) events.push({ at: item.submittedAt, label: "Submitted", who: item.assigneeName });
  if (item.reviewedAt) events.push({ at: item.reviewedAt, label: item.status === "verified" ? "Verified" : "Rejected", who: item.reviewedBy });
  return (
    <ul className="space-y-1">
      {events.map((e, i) => (
        <li key={i} className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <ClipboardList className="h-3 w-3" />
          <span className="font-medium text-foreground">{e.label}</span>
          {e.who && <span>by {e.who}</span>}
          <span>· {new Date(e.at).toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}
