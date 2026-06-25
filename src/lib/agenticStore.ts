// Agentic AI workforce store — local-only persistence for AI agent
// "personas" that work alongside human employees, the work assignments
// distributed to humans + agents, and the human verification of agent
// submissions. Everything lives in localStorage so the prototype works
// without a backend, but the MCP server (src/routes/api/mcp.ts) reads /
// writes from this same store so external MCP-speaking agents can fetch
// assignments and submit results over the wire.

export type AgentPersona = Readonly<{
  id: string;            // e.g. agt_xy12
  name: string;          // "Research Analyst"
  role: string;          // "AI Researcher"
  description: string;   // capability summary
  apiKey: string;        // bearer used by the external MCP client
  createdAt: string;
  createdBy: string;
}>;

export type AssignmentStatus =
  | "open"               // not yet picked up
  | "in_progress"        // claimed (agent) / accepted (human)
  | "submitted"          // agent or human submitted a result, awaiting verification
  | "verified"           // human reviewer approved
  | "rejected";          // human reviewer rejected (needs rework)

export type AssigneeKind = "human" | "agent";

export type Assignment = Readonly<{
  id: string;
  title: string;
  brief: string;
  project?: string;
  createdAt: string;
  createdBy: string;
  assigneeKind: AssigneeKind;
  assigneeId: string;     // empId for humans, agentId for agents
  assigneeName: string;
  status: AssignmentStatus;
  result?: string;
  submittedAt?: string;
  reviewerNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}>;

const AGENTS_KEY = "oncloud:agentic:agents:v1";
const ASSIGN_KEY = "oncloud:agentic:assignments:v1";

function read<T>(k: string, fb: T): T {
  if (typeof window === "undefined") return fb;
  try { return JSON.parse(window.localStorage.getItem(k) || "null") ?? fb; } catch { return fb; }
}
function write(k: string, v: unknown) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ }
}

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

function genApiKey() {
  // Not cryptographically strong — this is a local mock.
  return `mcp_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

// ── Seed a couple of demo personas on first read so the UI isn't empty.
function seedIfEmpty() {
  const existing = read<AgentPersona[]>(AGENTS_KEY, []);
  if (existing.length) return;
  const now = new Date().toISOString();
  const seeded: AgentPersona[] = [
    {
      id: uid("agt"), name: "Research Analyst", role: "AI Researcher",
      description: "Gathers market intel, summarises long documents, and drafts briefs.",
      apiKey: genApiKey(), createdAt: now, createdBy: "system",
    },
    {
      id: uid("agt"), name: "Copy Drafter", role: "AI Writer",
      description: "Produces first-draft copy, emails, and announcements from a brief.",
      apiKey: genApiKey(), createdAt: now, createdBy: "system",
    },
  ];
  write(AGENTS_KEY, seeded);
}

// ── Agents ────────────────────────────────────────────────────────────────
export function listAgents(): AgentPersona[] {
  seedIfEmpty();
  return read<AgentPersona[]>(AGENTS_KEY, []).slice().sort((a, b) => a.name.localeCompare(b.name));
}

export function getAgent(id: string): AgentPersona | undefined {
  return listAgents().find((a) => a.id === id);
}

export function getAgentByApiKey(apiKey: string): AgentPersona | undefined {
  return listAgents().find((a) => a.apiKey === apiKey);
}

export function createAgent(input: {
  name: string; role: string; description: string; createdBy: string;
}): AgentPersona {
  const name = input.name.trim();
  if (!name) throw new Error("Agent name is required");
  const agent: AgentPersona = {
    id: uid("agt"),
    name,
    role: input.role.trim() || "AI Agent",
    description: input.description.trim(),
    apiKey: genApiKey(),
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy || "system",
  };
  const all = listAgents();
  write(AGENTS_KEY, [agent, ...all]);
  return agent;
}

export function deleteAgent(id: string) {
  const all = listAgents().filter((a) => a.id !== id);
  write(AGENTS_KEY, all);
}

export function rotateAgentKey(id: string): AgentPersona | undefined {
  const all = listAgents();
  const idx = all.findIndex((a) => a.id === id);
  if (idx < 0) return undefined;
  const next: AgentPersona = { ...all[idx], apiKey: genApiKey() };
  all[idx] = next;
  write(AGENTS_KEY, all);
  return next;
}

// ── Assignments ───────────────────────────────────────────────────────────
export function listAssignments(): Assignment[] {
  return read<Assignment[]>(ASSIGN_KEY, []).slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function listAssignmentsForAgent(agentId: string, opts: { statuses?: AssignmentStatus[] } = {}): Assignment[] {
  const all = listAssignments().filter((a) => a.assigneeKind === "agent" && a.assigneeId === agentId);
  if (opts.statuses?.length) return all.filter((a) => opts.statuses!.includes(a.status));
  return all;
}

export function createAssignment(input: {
  title: string; brief: string; project?: string;
  assigneeKind: AssigneeKind; assigneeId: string; assigneeName: string;
  createdBy: string;
}): Assignment {
  const title = input.title.trim();
  if (!title) throw new Error("Title is required");
  const assignment: Assignment = {
    id: uid("asg"),
    title,
    brief: input.brief.trim(),
    project: input.project?.trim() || undefined,
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy,
    assigneeKind: input.assigneeKind,
    assigneeId: input.assigneeId,
    assigneeName: input.assigneeName,
    status: "open",
  };
  const all = listAssignments();
  write(ASSIGN_KEY, [assignment, ...all]);
  return assignment;
}

function updateAssignment(id: string, patch: Partial<Assignment>): Assignment {
  const all = listAssignments();
  const idx = all.findIndex((a) => a.id === id);
  if (idx < 0) throw new Error(`Assignment not found: ${id}`);
  const next: Assignment = { ...all[idx], ...patch };
  all[idx] = next;
  write(ASSIGN_KEY, all);
  return next;
}

export function claimAssignment(id: string, byKind: AssigneeKind, byId: string): Assignment {
  const a = listAssignments().find((x) => x.id === id);
  if (!a) throw new Error(`Assignment not found: ${id}`);
  if (a.assigneeKind !== byKind || a.assigneeId !== byId) {
    throw new Error("This assignment is not yours to claim");
  }
  if (a.status !== "open" && a.status !== "rejected") {
    throw new Error(`Cannot claim assignment in status: ${a.status}`);
  }
  return updateAssignment(id, { status: "in_progress" });
}

export function submitAssignmentResult(
  id: string,
  byKind: AssigneeKind,
  byId: string,
  result: string,
): Assignment {
  const a = listAssignments().find((x) => x.id === id);
  if (!a) throw new Error(`Assignment not found: ${id}`);
  if (a.assigneeKind !== byKind || a.assigneeId !== byId) {
    throw new Error("This assignment is not yours to submit");
  }
  if (a.status === "verified") throw new Error("Assignment already verified");
  const next = updateAssignment(id, {
    status: "submitted",
    result,
    submittedAt: new Date().toISOString(),
  });
  // Fire a notification when an AI agent submits — humans must verify.
  if (next.assigneeKind === "agent" && typeof window !== "undefined") {
    void import("./notificationsStore").then(({ pushNotification }) => {
      pushNotification({
        kind: "ai_submission_pending",
        title: "AI submission pending verification",
        body: `${next.assigneeName} submitted “${next.title}”${next.project ? ` · ${next.project}` : ""}`,
        assignmentId: next.id,
        dedupeKey: `${next.id}:submitted`,
      });
    });
  }
  return next;
}

export function reviewAssignment(
  id: string,
  decision: "verified" | "rejected",
  reviewer: string,
  note?: string,
): Assignment {
  const a = listAssignments().find((x) => x.id === id);
  if (!a) throw new Error(`Assignment not found: ${id}`);
  if (a.status !== "submitted") throw new Error("Only submitted assignments can be reviewed");
  const next = updateAssignment(id, {
    status: decision,
    reviewedBy: reviewer,
    reviewedAt: new Date().toISOString(),
    reviewerNote: note?.trim() || undefined,
  });
  if (typeof window !== "undefined") {
    void import("./notificationsStore").then(({ pushNotification }) => {
      pushNotification({
        kind: decision === "verified" ? "verification_approved" : "verification_rejected",
        title: decision === "verified" ? "Verification approved" : "Verification rejected",
        body: `${reviewer} ${decision === "verified" ? "approved" : "rejected"} “${next.title}” by ${next.assigneeName}`,
        assignmentId: next.id,
        dedupeKey: `${next.id}:${decision}`,
      });
    });
  }
  return next;
}
