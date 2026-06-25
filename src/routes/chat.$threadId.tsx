import { createFileRoute, useParams, useNavigate } from "@tanstack/react-router";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Sparkles, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadChatPdf } from "@/lib/chatPdf";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { getThread, saveThreadMessages, createThread, listThreads } from "@/lib/chatThreads";
import { useCurrentActor, actorLabel } from "@/lib/currentActor";
import { buildContextSnapshot, classifyRole } from "@/lib/chatContext";
import { toast } from "sonner";

export const Route = createFileRoute("/chat/$threadId")({
  component: ChatThreadPage,
});

const SUGGESTIONS_BY_ROLE: Record<string, string[]> = {
  ceo: [
    "Show me the top 3 at-risk projects with owners.",
    "What was last month's total payroll net and TDS?",
    "Who in Manufacturing is on probation right now?",
  ],
  manager: [
    "What's the status of my team's projects this sprint?",
    "Who in my team has pending leave requests?",
    "Summarise blockers from the latest DSRs.",
  ],
  employee: [
    "What's my leave balance?",
    "Show my last payslip net and deductions.",
    "What projects am I currently on?",
  ],
};

function ChatThreadPage() {
  const { threadId } = useParams({ from: "/chat/$threadId" });
  const navigate = useNavigate();
  const actor = useCurrentActor();
  const role = classifyRole(actor);

  // Ensure the thread exists; if not, create or redirect.
  useEffect(() => {
    const t = getThread(threadId);
    if (!t) {
      const existing = listThreads()[0];
      const target = existing ?? createThread(actor.id);
      navigate({ to: "/chat/$threadId", params: { threadId: target.id }, replace: true });
    }
  }, [threadId, actor.id, navigate]);

  const thread = getThread(threadId);
  const initialMessages = useMemo(() => thread?.messages ?? [], [thread?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ChatWindow
      key={threadId}
      threadId={threadId}
      initialMessages={initialMessages}
      actorLabelText={actorLabel(actor)}
      suggestions={SUGGESTIONS_BY_ROLE[role] ?? []}
    />
  );
}

function ChatWindow({
  threadId,
  initialMessages,
  actorLabelText,
  suggestions,
}: {
  threadId: string;
  initialMessages: any[];
  actorLabelText: string;
  suggestions: string[];
}) {
  const actor = useCurrentActor();
  const transport = useMemo(() => new DefaultChatTransport({ api: "/api/chat" }), []);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [input, setInput] = useState("");

  const { messages, sendMessage, status, error } = useChat({
    id: threadId,
    messages: initialMessages,
    transport,
    onError: (e) => toast.error(e.message || "AI request failed"),
  });

  // Persist messages whenever they change after a stream settles.
  useEffect(() => {
    if (status === "ready" || status === "error") {
      saveThreadMessages(threadId, messages);
    }
  }, [messages, status, threadId]);

  // Keep composer focused.
  useEffect(() => {
    textareaRef.current?.focus();
  }, [threadId, status]);

  const isBusy = status === "submitted" || status === "streaming";

  const submit = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;
    setInput("");
    try {
      const systemContext = await buildContextSnapshot(actor);
      await sendMessage(
        { text: trimmed },
        { body: { systemContext, actorLabel: actorLabelText } },
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send message");
    }
  };

  const onPromptSubmit = (message: PromptInputMessage) => {
    const text = message.text ?? input;
    void submit(text);
  };

  const hasMessages = messages.some((m) => m.role === "user" || m.role === "assistant");
  const onExportPdf = async () => {
    if (!hasMessages) {
      toast.info("Nothing to export yet — send a message first.");
      return;
    }
    const thread = getThread(threadId);
    const dates = messages
      .map((m: any) => (m.createdAt ? new Date(m.createdAt) : null))
      .filter(Boolean) as Date[];
    const dateRange =
      dates.length > 0
        ? `${dates[0].toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} – ${dates[dates.length - 1].toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
        : new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    const exportId = `EXP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const title = thread?.title ?? "Chat summary";
    try {
      const { bytes } = downloadChatPdf({
        title,
        actorLabel: actorLabelText,
        name: actor.name,
        role: actor.role,
        dateRange,
        exportId,
        messages: messages as any,
      });
      const { sha256Hex, appendExportAuditEntry } = await import("@/lib/exportAuditLog");
      const pdfSha256 = await sha256Hex(bytes);
      appendExportAuditEntry({
        exportId,
        threadId,
        threadTitle: title,
        userId: actor.id,
        userName: actor.name,
        role: actor.role,
        timestamp: Date.now(),
        pdfSha256,
        pdfBytes: bytes.byteLength,
        messageCount: messages.filter((m) => m.role === "user" || m.role === "assistant").length,
      });
      toast.success("Chat exported as PDF");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not export PDF");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b bg-background/60 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Bot className="h-4 w-4 text-primary" />
          OnCloud Assistant
        </div>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExportPdf}
            disabled={!hasMessages}
            className="h-7 gap-1.5 text-xs"
          >
            <FileDown className="h-3.5 w-3.5" />
            Export PDF
          </Button>
          <div className="text-[11px] text-muted-foreground">{actorLabelText}</div>
        </div>
      </header>

      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState
              icon={<Sparkles className="h-6 w-6 text-primary" />}
              title="Ask about projects, payroll, leaves, attendance…"
              description="Answers are scoped to your role and the data available in this workspace."
            >
              {suggestions.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void submit(s)}
                      className="rounded-full border border-border bg-muted/30 px-3 py-1.5 text-xs text-foreground hover:bg-muted"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </ConversationEmptyState>
          ) : (
            messages.map((m) => {
              const text = m.parts
                .map((p: any) => (p.type === "text" ? p.text : ""))
                .join("");
              return (
                <Message from={m.role} key={m.id}>
                  <MessageContent>
                    {m.role === "assistant" ? <MessageResponse>{text}</MessageResponse> : text}
                  </MessageContent>
                </Message>
              );
            })
          )}
          {status === "submitted" && (
            <Message from="assistant">
              <MessageContent>
                <Shimmer>Thinking…</Shimmer>
              </MessageContent>
            </Message>
          )}
          {error && (
            <p className="px-3 text-xs text-destructive">{error.message}</p>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t bg-background p-3">
        <PromptInput onSubmit={onPromptSubmit}>
          <PromptInputTextarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about projects, payroll, leaves…"
          />
          <PromptInputFooter className="justify-end">
            <PromptInputSubmit status={status} disabled={!input.trim() || isBusy} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
