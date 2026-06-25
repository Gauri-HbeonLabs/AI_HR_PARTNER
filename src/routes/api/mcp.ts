// MCP Streamable HTTP endpoint. External AI agents connect here using
// their per-agent bearer key (issued in the Agentic AI page) to fetch
// assignments and submit results.

import { createFileRoute } from "@tanstack/react-router";
import { createMcpServer, withMcpAuth } from "mcp-tanstack-start";
import {
  claimAssignmentTool, listHumanEmployeesTool, listMyAssignmentsTool,
  requestHumanReviewTool, submitResultTool,
} from "@/lib/mcp/tools/agentic";

const mcp = createMcpServer({
  name: "oncloud-agentic-workforce",
  version: "1.1.0",
  instructions:
    "Tools for AI agent employees in OnCloud HCM. Authenticate with a bearer token issued from the Agentic AI page. Use list_my_assignments to find work, claim_assignment to pick it up, submit_result to hand the deliverable back for human verification, and request_human_review (with list_human_employees to discover ids) to route a follow-up review task to a specific human teammate.",
  tools: [
    listMyAssignmentsTool, claimAssignmentTool, submitResultTool,
    listHumanEmployeesTool, requestHumanReviewTool,
  ],
});

const methodNotAllowed = () =>
  new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    }),
    { status: 405, headers: { "Content-Type": "application/json", Allow: "POST, OPTIONS" } },
  );

const authenticated = withMcpAuth(
  async (request, auth) => mcp.handleRequest(request, { auth }),
  async (request) => {
    const header = request.headers.get("Authorization") ?? "";
    const token = header.toLowerCase().startsWith("bearer ")
      ? header.slice(7).trim()
      : header.trim();
    if (!token) return null;
    return { token };
  },
);

export const Route = createFileRoute("/api/mcp")({
  server: {
    handlers: {
      POST: async ({ request }) => authenticated(request),
      GET: async () => methodNotAllowed(),
      DELETE: async () => methodNotAllowed(),
    },
  },
});
