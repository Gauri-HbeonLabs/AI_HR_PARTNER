import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertTriangle, Bot, Brain, ChevronRight, ClipboardCheck, FolderKanban,
  Loader2, RefreshCw, ShieldCheck, Sparkles, User, ArrowRight,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { projects, kanban, type ProjectCard, type Blocker } from "@/lib/projectsData";
import {
  createAssignment, listAgents, listAssignments,
  type AgentPersona, type Assignment,
} from "@/lib/agenticStore";
import { employees } from "@/lib/employees";
import { useCurrentActor } from "@/lib/currentActor";

export const Route = createFileRoute("/ai-ceo-review")({
  head: () => ({
    meta: [
      { title: "AI CEO Project Review · OnCloud HCM" },
      { name: "description", content: "Autonomous review of every project — surfaces blockers and assigns the next step to a human or AI agent." },
    ],
  }),
  component: AiCeoReview,
});

// ── Blocker detection ──────────────────────────────────────────────────────
const STALE_DAYS = 2;

function daysSince(iso: string) {
  return (Date.now() - new Date(iso).getTime()) / 86_400_000;
}

function detectBlockers(p: ProjectCard, assignments: Assignment[]): Blocker[] {
  const blockers: Blocker[] = [];
  const ours = assignments.filter((a) => a.project === p.name);
  const stuckKanban = kanban.filter((k) => k.project === p.name && k.risk >= 70);

  if (p.risk >= 70) {
    blockers.push({
      kind: "high_risk",
      severity: "high",
      summary: `Predictive risk at ${p.risk}/100`,
      detail: "Velocity is trailing plan and dependencies are slipping. Recommend reallocating capacity from a slacker project this week.",
      suggestedTitle: `Unblock ${p.name}: capacity reallocation plan`,
      suggestedBrief: `Risk on ${p.name} is ${p.risk}. Draft a 5-day reallocation plan: identify 2 engineers from projects with >20% slack, list trade-offs, and propose a daily standup cadence. Owner pod: ${p.owner}.`,
      suggestedAssignee: "ai",
    });
  } else if (p.risk >= 40) {
    blockers.push({
      kind: "high_risk",
      severity: "med",
      summary: `Risk creeping (${p.risk}/100)`,
      detail: "Two of the last three updates show slowing burndown. A focused review will keep this from turning red.",
      suggestedTitle: `Risk review for ${p.name}`,
      suggestedBrief: `Run a 30-minute risk review for ${p.name}. Identify top 3 risks, owner, and mitigation steps. Output a one-page memo.`,
      suggestedAssignee: "ai",
    });
  }

  if (p.progress < 30 && p.risk > 20) {
    blockers.push({
      kind: "no_progress",
      severity: "med",
      summary: `Only ${p.progress}% complete`,
      detail: "Project hasn't crossed 30% — likely a kick-off / scoping blocker.",
      suggestedTitle: `Kick-off accelerator for ${p.name}`,
      suggestedBrief: `Schedule and run a focused kick-off for ${p.name} this week. Confirm scope, owners, week-1 deliverables, and a definition of done.`,
      suggestedAssignee: "human",
    });
  }

  for (const k of stuckKanban) {
    blockers.push({
      kind: "high_risk",
      severity: "high",
      summary: `"${k.t}" is the critical bottleneck`,
      detail: `Task owned by ${k.o} has risk ${k.risk}/100. Recommend a daily unblocker huddle until risk < 40.`,
      suggestedTitle: `Daily unblocker huddle: ${k.t}`,
      suggestedBrief: `Stand up a 15-min daily huddle for "${k.t}" (${k.o}). Surface blockers, decide a one-thing-a-day, and report progress until risk drops below 40.`,
      suggestedAssignee: "human",
    });
  }

  for (const a of ours) {
    if ((a.status === "open" || a.status === "in_progress") && daysSince(a.createdAt) > STALE_DAYS) {
      blockers.push({
        kind: "stale_open",
        severity: "med",
        summary: `"${a.title}" stalled ${Math.floor(daysSince(a.createdAt))}d`,
        detail: `Assigned to ${a.assigneeName} (${a.assigneeKind}) and untouched. Either nudge the owner or reassign.`,
        suggestedTitle: `Nudge & reassign: ${a.title}`,
        suggestedBrief: `Task "${a.title}" on ${p.name} has been ${a.status} for ${Math.floor(daysSince(a.createdAt))} days with ${a.assigneeName}. Check status, escalate if blocked, or reassign.`,
        suggestedAssignee: "human",
      });
    }
    if (a.status === "submitted") {
      blockers.push({
        kind: "needs_review",
        severity: "low",
        summary: `"${a.title}" awaiting human review`,
        detail: `${a.assigneeName} submitted a deliverable. Review and verify so the project can move on.`,
        suggestedTitle: `Review submission: ${a.title}`,
        suggestedBrief: `Open ${a.title} from ${a.assigneeName} (${a.assigneeKind}). Verify, leave a note, and approve or send back.`,
        suggestedAssignee: "human",
      });
    }
    if (a.status === "rejected") {
      blockers.push({
        kind: "rejected_rework",
        severity: "med",
        summary: `"${a.title}" was rejected — needs rework`,
        detail: `Reviewer note: ${a.reviewerNote ?? "none"}. Rework owner: ${a.assigneeName}.`,
        suggestedTitle: `Rework: ${a.title}`,
        suggestedBrief: `Address the rejection notes on "${a.title}" and resubmit. Notes: ${a.reviewerNote ?? "see assignment"}.`,
        suggestedAssignee: a.assigneeKind === "agent" ? "ai" : "human",
      });
    }
  }

  return blockers;
}

function healthFor(p: ProjectCard, blockers: Blocker[]): "red" | "amber" | "green" {
  if (p.risk >= 70 || blockers.some((b) => b.severity === "high")) return "red";
  if (p.risk >= 40 || blockers.length > 0) return "amber";
  return "green";
}

// ── Page ───────────────────────────────────────────────────────────────────
function AiCeoReview() {
  const actor = useCurrentActor();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [agents, setAgents] = useState<AgentPersona[]>([]);
  const [scanning, setScanning] = useState(false);
  const [selected, setSelected] = useState<ProjectCard | null>(null);
  const [activeBlocker, setActiveBlocker] = useState<{ project: ProjectCard; blocker: Blocker } | null>(null);

  useEffect(() => {
    setAssignments(listAssignments());
    setAgents(listAgents());
  }, []);

  const reviews = useMemo(
    () => projects.map((p) => {
      const blockers = detectBlockers(p, assignments);
      return { project: p, blockers, health: healthFor(p, blockers) };
    }),
    [assignments],
  );

  const stats = useMemo(() => {
    const red = reviews.filter((r) => r.health === "red").length;
    const amber = reviews.filter((r) => r.health === "amber").length;
    const blockerCount = reviews.reduce((n, r) => n + r.blockers.length, 0);
    return { red, amber, green: reviews.length - red - amber, blockerCount };
  }, [reviews]);

  function runScan() {
    setScanning(true);
    setTimeout(() => {
      setAssignments(listAssignments());
      setScanning(false);
      toast.success("AI CEO review complete", {
        description: `${stats.blockerCount} blockers across ${reviews.length} projects · ${stats.red} red, ${stats.amber} amber.`,
      });
    }, 900);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AI CEO · Project review"
        title="Every project. Every blocker. Next step ready."
        description="The AI CEO scans every active project, identifies what's stuck, and stages the precise next step for a human or AI agent — one click to assign."
        actions={
          <>
            <Link to="/projects" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary">
              <FolderKanban className="h-4 w-4" /> Open board
            </Link>
            <button onClick={runScan} disabled={scanning} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow disabled:opacity-60">
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {scanning ? "Reviewing…" : "Run review"}
            </button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-4">
        <Tile label="Projects" value={reviews.length} tone="muted" />
        <Tile label="Red" value={stats.red} tone="red" />
        <Tile label="Amber" value={stats.amber} tone="amber" />
        <Tile label="Blockers detected" value={stats.blockerCount} tone="ai" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        {/* Project list */}
        <div className="space-y-3">
          {reviews.map(({ project, blockers, health }) => {
            const active = selected?.name === project.name;
            const tone =
              health === "red" ? "border-destructive/50" :
              health === "amber" ? "border-warning/50" : "border-success/40";
            const dot =
              health === "red" ? "bg-destructive" :
              health === "amber" ? "bg-warning" : "bg-success";
            return (
              <button
                key={project.name}
                onClick={() => setSelected(project)}
                className={`group flex w-full items-start gap-3 rounded-2xl border bg-card p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-glow ${active ? "ring-1 ring-ai/40 border-ai/50" : tone}`}
              >
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold">{project.name}</h3>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">{project.progress}%</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span>{project.owner}</span>·<span>Due {project.due}</span>·<span className="text-ai">Risk {project.risk}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {blockers.length === 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[10px] font-medium text-success">
                        <ShieldCheck className="h-3 w-3" /> Clear
                      </span>
                    ) : (
                      blockers.slice(0, 3).map((b, i) => (
                        <span key={i} className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          b.severity === "high" ? "border-destructive/40 bg-destructive/10 text-destructive" :
                          b.severity === "med" ? "border-warning/40 bg-warning/10 text-warning" :
                          "border-border bg-secondary text-muted-foreground"
                        }`}>{b.summary}</span>
                      ))
                    )}
                    {blockers.length > 3 && (
                      <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">+{blockers.length - 3}</span>
                    )}
                  </div>
                </div>
                <ChevronRight className="mt-1.5 h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
              </button>
            );
          })}
        </div>

        {/* Detail */}
        {(() => {
          const current = reviews.find((r) => r.project.name === selected?.name) ?? reviews[0];
          if (!current) return null;
          const { project, blockers, health } = current;
          return (
            <motion.div
              key={project.name}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{project.owner} · Due {project.due}</div>
                  <h2 className="mt-1 font-display text-xl font-semibold">{project.name}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Progress {project.progress}% · Risk {project.risk}/100 · Health{" "}
                    <span className={
                      health === "red" ? "text-destructive font-medium" :
                      health === "amber" ? "text-warning font-medium" : "text-success font-medium"
                    }>{health.toUpperCase()}</span>
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-display text-3xl font-semibold tabular-nums">{blockers.length}</div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">blockers</div>
                </div>
              </div>

              <Section title="AI CEO guidance" icon={Brain}>
                <p className="rounded-lg border border-ai/30 bg-ai/5 p-3 text-sm leading-relaxed">
                  {ceoNarrative(project, blockers)}
                </p>
              </Section>

              <Section title="Blockers & recommended next steps" icon={AlertTriangle}>
                {blockers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No blockers detected. The AI CEO recommends staying the course.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {blockers.map((b, i) => (
                      <li key={i} className="rounded-lg border border-border bg-background/40 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`inline-block h-1.5 w-1.5 rounded-full ${
                                b.severity === "high" ? "bg-destructive" : b.severity === "med" ? "bg-warning" : "bg-muted-foreground"
                              }`} />
                              <span className="text-sm font-medium">{b.summary}</span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">{b.detail}</p>
                            <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-ai">
                              <Sparkles className="h-3 w-3" /> Next step: <span className="text-foreground">{b.suggestedTitle}</span>
                            </div>
                          </div>
                          <button
                            onClick={() => setActiveBlocker({ project, blocker: b })}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-gradient-ai px-2.5 text-xs font-medium text-white shadow-glow"
                          >
                            {b.suggestedAssignee === "ai" ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                            Assign
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section title="Recent work on this project" icon={ClipboardCheck}>
                <RecentWork project={project.name} assignments={assignments} />
              </Section>
            </motion.div>
          );
        })()}
      </div>

      {activeBlocker && (
        <AssignNextStepDialog
          open={!!activeBlocker}
          onOpenChange={(o) => !o && setActiveBlocker(null)}
          project={activeBlocker.project}
          blocker={activeBlocker.blocker}
          agents={agents}
          actorName={actor.name}
          onAssigned={() => {
            setAssignments(listAssignments());
            setActiveBlocker(null);
          }}
        />
      )}
    </div>
  );
}

function ceoNarrative(p: ProjectCard, blockers: Blocker[]) {
  if (blockers.length === 0) {
    return `${p.name} is tracking well — risk ${p.risk}/100 and ${p.progress}% complete. No immediate intervention needed. Keep the weekly cadence and revisit at the next review.`;
  }
  const high = blockers.filter((b) => b.severity === "high").length;
  const lead = high > 0
    ? `${p.name} is at material risk: ${high} high-severity blocker${high > 1 ? "s" : ""} need immediate action.`
    : `${p.name} is slipping in places — ${blockers.length} blockers worth addressing this week.`;
  const top = blockers[0];
  return `${lead} Start with "${top.suggestedTitle}" — ${top.detail.toLowerCase()} Once cleared, re-run this review and reassess.`;
}

function RecentWork({ project, assignments }: { project: string; assignments: Assignment[] }) {
  const rows = assignments.filter((a) => a.project === project).slice(0, 5);
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No tracked assignments yet for this project.</p>;
  }
  return (
    <ul className="space-y-1.5">
      {rows.map((a) => (
        <li key={a.id} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-secondary/50">
          <div className="min-w-0">
            <div className="truncate font-medium">{a.title}</div>
            <div className="text-[11px] text-muted-foreground">{a.assigneeKind === "agent" ? "🤖" : "🧑"} {a.assigneeName}</div>
          </div>
          <StatusPill status={a.status} />
        </li>
      ))}
    </ul>
  );
}

function StatusPill({ status }: { status: Assignment["status"] }) {
  const map: Record<Assignment["status"], string> = {
    open: "bg-secondary text-muted-foreground border-border",
    in_progress: "bg-ai/10 text-ai border-ai/30",
    submitted: "bg-warning/15 text-warning border-warning/30",
    verified: "bg-success/15 text-success border-success/30",
    rejected: "bg-destructive/10 text-destructive border-destructive/30",
  };
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${map[status]}`}>{status.replace("_", " ")}</span>;
}

function Section({ title, icon: Icon, children }: { title: string; icon: any; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" /> {title}
      </div>
      {children}
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: number; tone: "ai" | "red" | "amber" | "muted" }) {
  const t =
    tone === "ai" ? "text-ai" :
    tone === "red" ? "text-destructive" :
    tone === "amber" ? "text-warning" : "text-foreground";
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 font-display text-3xl font-semibold ${t}`}>{value}</div>
    </div>
  );
}

// ── Assign next step dialog ────────────────────────────────────────────────
function AssignNextStepDialog({
  open, onOpenChange, project, blocker, agents, actorName, onAssigned,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project: ProjectCard;
  blocker: Blocker;
  agents: AgentPersona[];
  actorName: string;
  onAssigned: () => void;
}) {
  const [mode, setMode] = useState<"ai" | "human">(blocker.suggestedAssignee);
  const [title, setTitle] = useState(blocker.suggestedTitle);
  const [brief, setBrief] = useState(blocker.suggestedBrief);
  const [assigneeId, setAssigneeId] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(blocker.suggestedAssignee);
      setTitle(blocker.suggestedTitle);
      setBrief(blocker.suggestedBrief);
      setAssigneeId("");
      setError(null);
    }
  }, [open, blocker]);

  function submit() {
    try {
      if (!title.trim()) throw new Error("Title is required");
      if (!assigneeId) throw new Error(`Pick a${mode === "ai" ? "n AI agent" : " human reviewer"}`);
      let assigneeName = "";
      if (mode === "ai") {
        const a = agents.find((x) => x.id === assigneeId);
        if (!a) throw new Error("Agent not found");
        assigneeName = a.name;
      } else {
        const e = employees.find((x) => x.id === assigneeId);
        if (!e) throw new Error("Employee not found");
        assigneeName = e.n;
      }
      const created = createAssignment({
        title, brief, project: project.name,
        assigneeKind: mode === "ai" ? "agent" : "human",
        assigneeId,
        assigneeName,
        createdBy: `🧠 AI CEO · via ${actorName}`,
      });
      toast.success(`Assigned “${created.title}” to ${assigneeName}`, {
        description: mode === "ai" ? "AI will pick it up on next MCP poll." : "Human reviewer notified.",
      });
      onAssigned();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not assign");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-ai" /> AI CEO · Next step for {project.name}</DialogTitle>
          <DialogDescription>
            Review the AI CEO's recommended next step, choose an assignee, and dispatch it. The work appears immediately in the project board and the assignee's queue.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { setMode("ai"); setAssigneeId(""); }}
              className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition ${
                mode === "ai" ? "border-ai/60 bg-ai/10 text-ai" : "border-border bg-card text-muted-foreground hover:bg-secondary"
              }`}
            ><Bot className="h-4 w-4" /> AI agent</button>
            <button
              type="button"
              onClick={() => { setMode("human"); setAssigneeId(""); }}
              className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition ${
                mode === "human" ? "border-primary/60 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-secondary"
              }`}
            ><User className="h-4 w-4" /> Human employee</button>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground">Title</label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Brief</label>
            <Textarea value={brief} onChange={(e) => setBrief(e.target.value)} rows={4} />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">{mode === "ai" ? "AI agent" : "Human employee"}</label>
            <Select value={assigneeId} onValueChange={setAssigneeId}>
              <SelectTrigger>
                <SelectValue placeholder={mode === "ai" ? "Pick an AI agent" : "Pick an employee"} />
              </SelectTrigger>
              <SelectContent>
                {mode === "ai"
                  ? agents.length === 0
                    ? <div className="px-2 py-1.5 text-xs text-muted-foreground">No AI agents — register one in Agentic AI.</div>
                    : agents.map((a) => (
                        <SelectItem key={a.id} value={a.id}>🤖 {a.name} · {a.role}</SelectItem>
                      ))
                  : employees.map((e) => (
                      <SelectItem key={e.id} value={e.id}>🧑 {e.n} · {e.role}</SelectItem>
                    ))
                }
              </SelectContent>
            </Select>
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit}>
            {mode === "ai" ? <Bot className="mr-1.5 h-4 w-4" /> : <User className="mr-1.5 h-4 w-4" />}
            Dispatch next step
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
