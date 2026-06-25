// MCP tools exposed by /api/mcp. These let an external MCP-speaking
// AI agent (the bearer key identifies WHICH agent persona) discover the
// work assigned to it and submit results back for human verification.

import { defineTool } from "mcp-tanstack-start";
import { z } from "zod";
import {
  claimAssignment, createAssignment, getAgentByApiKey, listAssignmentsForAgent,
  submitAssignmentResult,
} from "@/lib/agenticStore";
import { employees } from "@/lib/employees";

function requireAgentFromAuth(auth: unknown) {
  const token = typeof auth === "object" && auth !== null && "token" in auth
    ? String((auth as { token: unknown }).token ?? "")
    : "";
  if (!token) throw new Error("Missing bearer token");
  const agent = getAgentByApiKey(token);
  if (!agent) throw new Error("Unknown agent — bearer token does not match any registered agent");
  return agent;
}

function jsonResult(payload: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }] };
}

export const listMyAssignmentsTool = defineTool({
  name: "list_my_assignments",
  description:
    "List the work assignments currently routed to the calling AI agent. Optionally filter by status (default: open + in_progress + rejected).",
  parameters: z.object({
    status: z
      .array(z.enum(["open", "in_progress", "submitted", "verified", "rejected"]))
      .optional(),
  }),
  execute: async ({ status }, { auth }) => {
    const agent = requireAgentFromAuth(auth);
    const rows = listAssignmentsForAgent(agent.id, {
      statuses: status ?? ["open", "in_progress", "rejected"],
    });
    return jsonResult({
      agent: { id: agent.id, name: agent.name, role: agent.role },
      assignments: rows.map((a) => ({
        id: a.id, title: a.title, brief: a.brief, project: a.project,
        status: a.status, createdAt: a.createdAt, reviewerNote: a.reviewerNote,
      })),
    });
  },
});

export const claimAssignmentTool = defineTool({
  name: "claim_assignment",
  description: "Mark an open (or rejected/rework) assignment as in_progress so humans see it's being worked on.",
  parameters: z.object({ assignment_id: z.string() }),
  execute: async ({ assignment_id }, { auth }) => {
    const agent = requireAgentFromAuth(auth);
    const next = claimAssignment(assignment_id, "agent", agent.id);
    return jsonResult({ ok: true, assignment: next });
  },
});

export const submitResultTool = defineTool({
  name: "submit_result",
  description:
    "Submit the agent's completed work for human verification. The assignment moves to status=submitted and a human reviewer must approve or reject it before it counts as done.",
  parameters: z.object({
    assignment_id: z.string(),
    result: z.string().min(1).max(20_000).describe("The deliverable / answer text the human reviewer will inspect."),
  }),
  execute: async ({ assignment_id, result }, { auth }) => {
    const agent = requireAgentFromAuth(auth);
    const next = submitAssignmentResult(assignment_id, "agent", agent.id, result);
    return jsonResult({
      ok: true,
      assignment: next,
      message: "Submitted. A human reviewer will verify your output before it is marked complete.",
    });
  },
});

export const listHumanEmployeesTool = defineTool({
  name: "list_human_employees",
  description:
    "List human employees the agent can route review or follow-up work to. Returns id, name, role, and department.",
  parameters: z.object({
    department: z.string().optional().describe("Optional department filter (case-insensitive substring match)."),
  }),
  execute: async ({ department }) => {
    const dep = department?.trim().toLowerCase();
    const rows = employees
      .filter((e) => !dep || e.dept.toLowerCase().includes(dep))
      .map((e) => ({ id: e.id, name: e.n, role: e.role, department: e.dept }));
    return jsonResult({ employees: rows });
  },
});

export const requestHumanReviewTool = defineTool({
  name: "request_human_review",
  description:
    "Create a new assignment for a human employee — typically asking them to review the agent's deliverable. The human will see it in their queue and on the Agentic project board. Use list_human_employees first to discover valid employee_id values.",
  parameters: z.object({
    employee_id: z.string().describe("Target human employee id, e.g. EMP-1024."),
    title: z.string().min(1).max(200),
    brief: z.string().min(1).max(20_000).describe("What you want the human to review or do, including any context they need."),
    project: z.string().optional(),
    source_assignment_id: z.string().optional().describe("If this review relates to one of your prior assignments, include its id so the human has the link."),
  }),
  execute: async ({ employee_id, title, brief, project, source_assignment_id }, { auth }) => {
    const agent = requireAgentFromAuth(auth);
    const human = employees.find((e) => e.id === employee_id);
    if (!human) throw new Error(`Unknown employee_id: ${employee_id}. Call list_human_employees to discover valid ids.`);
    const fullBrief = source_assignment_id
      ? `${brief}\n\n— Linked to assignment ${source_assignment_id}`
      : brief;
    const created = createAssignment({
      title,
      brief: fullBrief,
      project,
      assigneeKind: "human",
      assigneeId: human.id,
      assigneeName: human.n,
      createdBy: `🤖 ${agent.name}`,
    });
    return jsonResult({
      ok: true,
      assignment: created,
      message: `Review task routed to ${human.n} (${human.role}). They will see it in their queue.`,
    });
  },
});
