import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Plus, GripVertical, Sparkles, Bot } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  type AgentPersona, createAssignment, listAgents,
} from "@/lib/agenticStore";
import { useCurrentActor } from "@/lib/currentActor";

export const Route = createFileRoute("/projects")({
  head: () => ({ meta: [{ title: "Projects · OnCloud HCM" }, { name: "description", content: "Critical path tracking with predictive risk scoring." }] }),
  component: Projects,
});

const cols = [
  { name: "Backlog", color: "bg-muted-foreground/40", items: [
    { t: "Compile vendor RFQs", o: "Procurement", risk: 12 },
    { t: "Define Omega-V3 spec", o: "Product", risk: 22 },
  ]},
  { name: "In Progress", color: "bg-ai", items: [
    { t: "Prototype build", o: "Mfg Wing", risk: 78 },
    { t: "QA bug bash", o: "QA Pod", risk: 41 },
    { t: "ECR v2.0 validation", o: "Payroll", risk: 8 },
  ]},
  { name: "Review", color: "bg-warning", items: [
    { t: "Industrial design v4", o: "K. Iyer", risk: 18 },
  ]},
  { name: "Shipped", color: "bg-success", items: [
    { t: "Pilot shipment plan", o: "Logistics", risk: 0 },
    { t: "Recruitment Q3 cohort", o: "HR", risk: 0 },
  ]},
];

const projects = [
  { name: "Project Omega · V2", risk: 78, owner: "Mfg + QA", due: "12 Oct", progress: 62 },
  { name: "Helios CRM rollout", risk: 24, owner: "Sales Ops", due: "30 Nov", progress: 41 },
  { name: "Plant 2 ERP migration", risk: 52, owner: "IT", due: "15 Dec", progress: 28 },
  { name: "DPDP audit readiness", risk: 18, owner: "Compliance", due: "01 Jan", progress: 74 },
];

function Projects() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Critical path · Live"
        title="Projects"
        description="The AI CEO recalculates predictive risk every 8 minutes from velocity, capacity, and dependency graphs."
        actions={
          <>
            <AssignToAiDialog
              trigger={
                <button className="inline-flex h-9 items-center gap-1.5 rounded-md border border-ai/40 bg-ai/10 px-3 text-sm font-medium text-ai hover:bg-ai/15">
                  <Bot className="h-4 w-4" /> Assign to AI
                </button>
              }
            />
            <button onClick={() => toast("Standup digest sent to #project-omega")} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"><Sparkles className="h-4 w-4" /> AI standup digest</button>
            <button onClick={() => toast.success("New project draft created")} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" /> New project</button>
          </>
        }
      />

      {/* Project pipeline */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {projects.map((p) => {
          const tone = p.risk > 70 ? "bg-destructive" : p.risk > 40 ? "bg-warning" : "bg-success";
          return (
            <div key={p.name} className="rounded-2xl border border-border bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-glow">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">{p.owner}</div>
                  <h3 className="mt-0.5 font-display text-base font-semibold leading-tight">{p.name}</h3>
                </div>
                <div className="text-right">
                  <div className="font-display text-2xl font-semibold tabular-nums">{p.risk}</div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">risk</div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Due {p.due}</span>
                <span className="font-mono tabular-nums text-muted-foreground">{p.progress}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className={`h-full rounded-full ${tone}`} style={{ width: `${p.progress}%` }} />
              </div>
              <div className="mt-3 flex justify-end">
                <AssignToAiDialog
                  defaultProject={p.name}
                  trigger={
                    <button className="inline-flex items-center gap-1 rounded-md border border-ai/30 bg-ai/5 px-2 py-1 text-[11px] font-medium text-ai hover:bg-ai/10">
                      <Bot className="h-3 w-3" /> Assign to AI
                    </button>
                  }
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Kanban */}
      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[900px] gap-4 lg:grid-cols-4">
          {cols.map((c) => (
            <div key={c.name} className="rounded-2xl border border-border bg-secondary/30 p-3">
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${c.color}`} />
                  <span className="text-sm font-semibold">{c.name}</span>
                  <span className="rounded bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{c.items.length}</span>
                </div>
                <button onClick={() => toast(`New card added to ${c.name}`)} className="rounded p-1 hover:bg-card" aria-label={`Add card to ${c.name}`}><Plus className="h-3.5 w-3.5" /></button>
              </div>
              <div className="space-y-2">
                {c.items.map((it) => {
                  const tone = it.risk > 70 ? "border-l-destructive" : it.risk > 30 ? "border-l-warning" : "border-l-success";
                  return (
                    <div key={it.t} className={`group rounded-lg border border-border border-l-4 ${tone} bg-card p-3 shadow-card transition hover:-translate-y-0.5`}>
                      <div className="flex items-start gap-2">
                        <GripVertical className="mt-0.5 h-3.5 w-3.5 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium leading-snug">{it.t}</div>
                          <div className="mt-1 flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">{it.o}</span>
                            <span className="font-mono tabular-nums text-muted-foreground">risk {it.risk}</span>
                          </div>
                          <div className="mt-2 flex justify-end">
                            <AssignToAiDialog
                              defaultTitle={it.t}
                              defaultProject={it.o}
                              trigger={
                                <button className="inline-flex items-center gap-1 rounded-md border border-ai/30 bg-ai/5 px-1.5 py-0.5 text-[10px] font-medium text-ai hover:bg-ai/10">
                                  <Bot className="h-2.5 w-2.5" /> AI
                                </button>
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AssignToAiDialog({
  trigger, defaultTitle = "", defaultProject = "",
}: { trigger: React.ReactNode; defaultTitle?: string; defaultProject?: string }) {
  const actor = useCurrentActor();
  const [open, setOpen] = useState(false);
  const [agents, setAgents] = useState<AgentPersona[]>([]);
  const [title, setTitle] = useState(defaultTitle);
  const [brief, setBrief] = useState("");
  const [project, setProject] = useState(defaultProject);
  const [agentId, setAgentId] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAgents(listAgents());
      setTitle(defaultTitle);
      setProject(defaultProject);
      setBrief("");
      setAgentId("");
      setError(null);
    }
  }, [open, defaultTitle, defaultProject]);

  const hasAgents = useMemo(() => agents.length > 0, [agents]);

  function submit() {
    try {
      if (!title.trim()) throw new Error("Add a task title");
      if (!agentId) throw new Error("Pick an AI agent");
      const agent = agents.find((a) => a.id === agentId);
      if (!agent) throw new Error("Agent not found");
      const created = createAssignment({
        title, brief, project: project || undefined,
        assigneeKind: "agent",
        assigneeId: agent.id,
        assigneeName: agent.name,
        createdBy: actor.name,
      });
      toast.success(`Assigned “${created.title}” to ${agent.name}`, {
        description: "The agent will see it on its next MCP poll.",
      });
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not assign");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Bot className="h-4 w-4 text-ai" /> Assign work to an AI agent</DialogTitle>
          <DialogDescription>
            Route this task to an AI agent employee. The agent picks it up over MCP, submits a deliverable, and a human verifies it before it's marked done.
          </DialogDescription>
        </DialogHeader>

        {!hasAgents ? (
          <div className="rounded-md border border-dashed border-border bg-secondary/30 p-4 text-sm">
            <p className="text-muted-foreground">No AI agents registered yet.</p>
            <Link to="/agentic" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <Plus className="h-3.5 w-3.5" /> Register an AI agent
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Task title</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Summarise vendor RFQs" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Project (optional)</label>
              <Input value={project} onChange={(e) => setProject(e.target.value)} placeholder="e.g. Project Omega · V2" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Brief</label>
              <Textarea value={brief} onChange={(e) => setBrief(e.target.value)} rows={3} placeholder="Context, inputs, definition of done…" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">AI agent</label>
              <Select value={agentId} onValueChange={setAgentId}>
                <SelectTrigger><SelectValue placeholder="Pick an AI agent" /></SelectTrigger>
                <SelectContent>
                  {agents.map((a) => (
                    <SelectItem key={a.id} value={a.id}>🤖 {a.name} · {a.role}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          {hasAgents && (
            <Button onClick={submit}>
              <Bot className="mr-1.5 h-4 w-4" /> Assign to AI
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
