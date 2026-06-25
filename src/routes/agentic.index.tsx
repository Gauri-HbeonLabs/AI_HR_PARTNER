import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Bot, Plus, KeyRound, RefreshCw, Trash2, Copy, CheckCircle2, XCircle,
  Sparkles, ClipboardList, ShieldCheck, Users,
} from "lucide-react";
import { employees } from "@/lib/employees";
import { useCurrentActor } from "@/lib/currentActor";
import {
  type AgentPersona, type Assignment, createAgent, createAssignment,
  deleteAgent, listAgents, listAssignments, reviewAssignment, rotateAgentKey,
} from "@/lib/agenticStore";

export const Route = createFileRoute("/agentic/")({
  head: () => ({
    meta: [
      { title: "Agentic AI Workforce · OnCloud HCM" },
      { name: "description", content: "Assign work to AI agents and human employees side-by-side via MCP, with human verification of every AI deliverable." },
    ],
  }),
  component: AgenticPage,
});

const STATUS_TONE: Record<Assignment["status"], string> = {
  open: "bg-muted text-foreground",
  in_progress: "bg-ai/15 text-ai",
  submitted: "bg-warning/15 text-warning",
  verified: "bg-success/15 text-success",
  rejected: "bg-destructive/15 text-destructive",
};

function useRerender() {
  const [, set] = useState(0);
  return () => set((n) => n + 1);
}

function AgenticPage() {
  const actor = useCurrentActor();
  const rerender = useRerender();
  // Force one re-read after mount so client-side localStorage data (seeded
  // agents, persisted assignments) overrides the empty SSR snapshot.
  useEffect(() => { rerender(); }, []);
  const agents = listAgents();
  const assignments = listAssignments();

  const mcpUrl = useMemo(() => {
    if (typeof window === "undefined") return "/api/mcp";
    return `${window.location.origin}/api/mcp`;
  }, []);

  const awaiting = assignments.filter((a) => a.status === "submitted");
  const active = assignments.filter((a) => a.status === "open" || a.status === "in_progress" || a.status === "rejected");
  const done = assignments.filter((a) => a.status === "verified");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Agentic AI · Live"
        title="Agentic AI Workforce"
        description="AI agents work alongside human employees over MCP. Every AI deliverable is verified by a human before it counts as complete — so machine speed never trades off accuracy."
      />

      {/* MCP endpoint */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" /> MCP server endpoint
            </div>
            <h2 className="mt-1 font-display text-lg font-semibold">External agents connect here</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Any MCP-speaking AI agent can connect using Streamable HTTP POST with the per-agent bearer token below. Available tools: <code className="rounded bg-secondary px-1 py-0.5 text-xs">list_my_assignments</code>, <code className="rounded bg-secondary px-1 py-0.5 text-xs">claim_assignment</code>, <code className="rounded bg-secondary px-1 py-0.5 text-xs">submit_result</code>.
            </p>
          </div>
          <CopyButton value={mcpUrl} />
        </div>
        <div className="mt-3 break-all rounded-md border border-border bg-secondary/40 px-3 py-2 font-mono text-xs">{mcpUrl}</div>
      </section>

      {/* Register / list agents */}
      <section className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <NewAgentCard onCreated={rerender} actorName={actor.name} />
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="mb-3 flex items-center gap-2">
            <Bot className="h-4 w-4 text-ai" />
            <h2 className="font-display text-base font-semibold">AI agent employees</h2>
            <Badge variant="secondary" className="ml-1">{agents.length}</Badge>
          </div>
          <div className="space-y-3">
            {agents.length === 0 && <p className="text-sm text-muted-foreground">No agents yet — add one on the left.</p>}
            {agents.map((a) => (
              <AgentRow key={a.id} agent={a} onChanged={rerender} />
            ))}
          </div>
        </div>
      </section>

      {/* Assign work */}
      <NewAssignmentCard agents={agents} actorName={actor.name} onCreated={rerender} />

      {/* Verification queue */}
      <section className="rounded-2xl border border-warning/40 bg-card p-5 shadow-card">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-warning" />
          <h2 className="font-display text-base font-semibold">Awaiting human verification</h2>
          <Badge className="ml-1 bg-warning text-warning-foreground">{awaiting.length}</Badge>
        </div>
        {awaiting.length === 0 && <p className="text-sm text-muted-foreground">Nothing to verify right now.</p>}
        <div className="space-y-3">
          {awaiting.map((a) => (
            <VerificationCard key={a.id} assignment={a} reviewer={actor.name} onReviewed={rerender} />
          ))}
        </div>
      </section>

      {/* Active assignments */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="mb-3 flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-ai" />
          <h2 className="font-display text-base font-semibold">Active assignments</h2>
          <Badge variant="secondary" className="ml-1">{active.length}</Badge>
        </div>
        <AssignmentTable rows={active} />
      </section>

      {/* Completed */}
      {done.length > 0 && (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="mb-3 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" />
            <h2 className="font-display text-base font-semibold">Verified & complete</h2>
            <Badge variant="secondary" className="ml-1">{done.length}</Badge>
          </div>
          <AssignmentTable rows={done} showResult />
        </section>
      )}
    </div>
  );
}

// ── Components ──────────────────────────────────────────────────────────────

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }
        catch { /* ignore */ }
      }}
    >
      <Copy className="mr-1.5 h-3.5 w-3.5" />
      {copied ? "Copied" : label}
    </Button>
  );
}

function NewAgentCard({ onCreated, actorName }: { onCreated: () => void; actorName: string }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <div className="mb-3 flex items-center gap-2">
        <Plus className="h-4 w-4 text-ai" />
        <h2 className="font-display text-base font-semibold">Add an AI agent</h2>
      </div>
      <div className="space-y-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground">Persona name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. SEO Researcher" />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Role title</label>
          <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. AI Marketing Analyst" />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">What it does</label>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Capability summary so humans know when to route work to this agent." rows={3} />
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <Button
          onClick={() => {
            try {
              createAgent({ name, role, description, createdBy: actorName });
              setName(""); setRole(""); setDescription(""); setError(null);
              onCreated();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not create agent");
            }
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" /> Register agent
        </Button>
      </div>
    </div>
  );
}

function AgentRow({ agent, onChanged }: { agent: AgentPersona; onChanged: () => void }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="rounded-lg border border-border bg-secondary/30 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-ai text-[11px] font-semibold text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{agent.name}</div>
              <div className="truncate text-xs text-muted-foreground">{agent.role}</div>
            </div>
          </div>
          {agent.description && <p className="mt-2 text-xs text-muted-foreground">{agent.description}</p>}
        </div>
        <div className="flex gap-1.5">
          <Button variant="outline" size="sm" onClick={() => { rotateAgentKey(agent.id); onChanged(); }} title="Rotate API key">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => { deleteAgent(agent.id); onChanged(); }} title="Remove agent">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <div className="mt-3 rounded-md border border-border bg-card px-2.5 py-2">
        <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
          <span className="flex items-center gap-1"><KeyRound className="h-3 w-3" /> Bearer token</span>
          <div className="flex gap-1.5">
            <button className="text-xs text-primary hover:underline" onClick={() => setRevealed((r) => !r)}>
              {revealed ? "Hide" : "Reveal"}
            </button>
            <CopyButton value={agent.apiKey} label="Copy key" />
          </div>
        </div>
        <div className="mt-1 break-all font-mono text-xs">
          {revealed ? agent.apiKey : agent.apiKey.replace(/.(?=.{6})/g, "•")}
        </div>
      </div>
    </div>
  );
}

function NewAssignmentCard({
  agents, actorName, onCreated,
}: { agents: AgentPersona[]; actorName: string; onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [project, setProject] = useState("");
  const [assignee, setAssignee] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(() => {
    const agentOpts = agents.map((a) => ({ value: `agent:${a.id}`, label: `🤖 ${a.name} (${a.role})` }));
    const humanOpts = employees.map((e) => ({ value: `human:${e.id}`, label: `👤 ${e.n} (${e.role})` }));
    return [...agentOpts, ...humanOpts];
  }, [agents]);

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <div className="mb-3 flex items-center gap-2">
        <Users className="h-4 w-4 text-primary" />
        <h2 className="font-display text-base font-semibold">Assign new work</h2>
        <span className="text-xs text-muted-foreground">— route to any human or AI agent on the team.</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="text-xs font-medium text-muted-foreground">Task title</label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Summarise Q3 competitor launches" />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Project (optional)</label>
          <Input value={project} onChange={(e) => setProject(e.target.value)} placeholder="e.g. Omega-V3" />
        </div>
        <div className="md:col-span-2">
          <label className="text-xs font-medium text-muted-foreground">Brief</label>
          <Textarea value={brief} onChange={(e) => setBrief(e.target.value)} rows={3} placeholder="Context, inputs, definition of done…" />
        </div>
        <div className="md:col-span-2">
          <label className="text-xs font-medium text-muted-foreground">Assignee</label>
          <Select value={assignee} onValueChange={setAssignee}>
            <SelectTrigger><SelectValue placeholder="Pick a human teammate or AI agent" /></SelectTrigger>
            <SelectContent>
              {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
      <div className="mt-3">
        <Button
          onClick={() => {
            try {
              if (!assignee) throw new Error("Pick an assignee");
              const [kind, id] = assignee.split(":");
              let name = "";
              if (kind === "agent") name = agents.find((a) => a.id === id)?.name ?? "";
              else name = employees.find((e) => e.id === id)?.n ?? "";
              if (!name) throw new Error("Assignee not found");
              createAssignment({
                title, brief, project: project || undefined,
                assigneeKind: kind === "agent" ? "agent" : "human",
                assigneeId: id, assigneeName: name, createdBy: actorName,
              });
              setTitle(""); setBrief(""); setProject(""); setAssignee(""); setError(null);
              onCreated();
            } catch (e) { setError(e instanceof Error ? e.message : "Could not assign"); }
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" /> Assign work
        </Button>
      </div>
    </section>
  );
}

function VerificationCard({
  assignment, reviewer, onReviewed,
}: { assignment: Assignment; reviewer: string; onReviewed: () => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-lg border border-warning/30 bg-warning/5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge className={STATUS_TONE[assignment.status]}>{assignment.status}</Badge>
            <span className="text-xs text-muted-foreground">{assignment.assigneeKind === "agent" ? "🤖" : "👤"} {assignment.assigneeName}</span>
            {assignment.project && <span className="text-xs text-muted-foreground">· {assignment.project}</span>}
          </div>
          <h3 className="mt-1 font-display text-sm font-semibold">{assignment.title}</h3>
          {assignment.brief && <p className="mt-1 text-xs text-muted-foreground">{assignment.brief}</p>}
        </div>
        <span className="whitespace-nowrap text-[11px] text-muted-foreground">
          submitted {assignment.submittedAt ? new Date(assignment.submittedAt).toLocaleString() : "—"}
        </span>
      </div>
      {assignment.result && (
        <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-card p-3 text-xs">{assignment.result}</pre>
      )}
      <div className="mt-3 grid gap-2 md:grid-cols-[1fr_auto_auto]">
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reviewer note (required when rejecting)" />
        <Button
          variant="outline"
          onClick={() => {
            try {
              if (!note.trim()) { setError("Add a reviewer note before rejecting"); return; }
              reviewAssignment(assignment.id, "rejected", reviewer, note);
              setError(null); onReviewed();
            } catch (e) { setError(e instanceof Error ? e.message : "Could not reject"); }
          }}
        >
          <XCircle className="mr-1.5 h-4 w-4 text-destructive" /> Reject
        </Button>
        <Button
          onClick={() => {
            try {
              reviewAssignment(assignment.id, "verified", reviewer, note);
              setError(null); onReviewed();
            } catch (e) { setError(e instanceof Error ? e.message : "Could not verify"); }
          }}
        >
          <CheckCircle2 className="mr-1.5 h-4 w-4" /> Verify
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}

function AssignmentTable({ rows, showResult = false }: { rows: Assignment[]; showResult?: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No assignments.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="py-2 pr-3">Status</th>
            <th className="py-2 pr-3">Title</th>
            <th className="py-2 pr-3">Assignee</th>
            <th className="py-2 pr-3">Project</th>
            <th className="py-2 pr-3">Created</th>
            {showResult && <th className="py-2 pr-3">Result</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((a) => (
            <tr key={a.id} className="align-top">
              <td className="py-2 pr-3"><Badge className={STATUS_TONE[a.status]}>{a.status}</Badge></td>
              <td className="py-2 pr-3">
                <div className="font-medium">{a.title}</div>
                {a.brief && <div className="text-xs text-muted-foreground">{a.brief}</div>}
                {a.reviewerNote && <div className="mt-1 text-xs text-warning">Reviewer: {a.reviewerNote}</div>}
              </td>
              <td className="py-2 pr-3 text-xs">{a.assigneeKind === "agent" ? "🤖" : "👤"} {a.assigneeName}</td>
              <td className="py-2 pr-3 text-xs text-muted-foreground">{a.project ?? "—"}</td>
              <td className="py-2 pr-3 text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleString()}</td>
              {showResult && (
                <td className="py-2 pr-3 text-xs">
                  <pre className="max-h-32 max-w-md overflow-auto whitespace-pre-wrap rounded bg-secondary/40 p-2">{a.result ?? "—"}</pre>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
