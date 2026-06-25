import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";

type ChatRequestBody = {
  messages?: unknown;
  systemContext?: string;
  actorLabel?: string;
};

const BASE_SYSTEM = `You are OnCloud Assistant, an HR + operations AI helper inside an Indian HCM platform.
You answer questions from employees, managers, and the CEO about projects, payroll, leaves, attendance, DSRs, goals, and other workforce data.

Rules:
- Use ONLY the data provided in the "LIVE DATA SNAPSHOT" section below to answer factual questions. Do not invent employees, salaries, leave balances or project status.
- If the answer is not in the snapshot, say so plainly and suggest where in the app (Payroll, Leave, Projects, etc.) the user can find it.
- Respect role scope: the snapshot has already been filtered to what the current user is allowed to see. Never speculate about data outside it.
- Be concise. Use short paragraphs, bullet lists, and INR formatting (₹) where relevant.
- For payroll figures show the cycle (YYYY-MM). For leave balances show entitled / used / available.
- Refuse to expose sensitive raw fields like PAN, full Aadhaar, or bank account numbers.`;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as ChatRequestBody;
        const { messages, systemContext, actorLabel } = body;

        if (!Array.isArray(messages)) {
          return new Response("Messages are required", { status: 400 });
        }

        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return new Response("Missing LOVABLE_API_KEY", { status: 500 });
        }

        const gateway = createLovableAiGatewayProvider(key);
        const model = gateway("google/gemini-3-flash-preview");

        const system = [
          BASE_SYSTEM,
          actorLabel ? `\nCURRENT USER: ${actorLabel}` : "",
          systemContext ? `\nLIVE DATA SNAPSHOT (already role-scoped):\n${systemContext}` : "\nLIVE DATA SNAPSHOT: (none provided)",
        ].join("\n");

        try {
          const result = streamText({
            model,
            system,
            messages: await convertToModelMessages(messages as UIMessage[]),
          });

          return result.toUIMessageStreamResponse({
            originalMessages: messages as UIMessage[],
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : "AI request failed";
          return new Response(message, { status: 500 });
        }
      },
    },
  },
});
