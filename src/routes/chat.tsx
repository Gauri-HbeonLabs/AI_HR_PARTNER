import { createFileRoute, Outlet, Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Bot, MessageSquarePlus, Trash2, ShieldCheck } from "lucide-react";
import { useThreads, createThread, deleteThread, listThreads } from "@/lib/chatThreads";
import { useCurrentActor } from "@/lib/currentActor";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/chat")({
  component: ChatLayout,
});

function ChatLayout() {
  const threads = useThreads();
  const actor = useCurrentActor();
  const navigate = useNavigate();
  const path = useRouterState({ select: (r) => r.location.pathname });

  // If at /chat with no thread, ensure one exists and navigate to it.
  useEffect(() => {
    if (path !== "/chat") return;
    const existing = listThreads();
    const t = existing[0] ?? createThread(actor.id);
    navigate({ to: "/chat/$threadId", params: { threadId: t.id }, replace: true });
  }, [path, actor.id, navigate]);

  const handleNew = () => {
    const t = createThread(actor.id);
    navigate({ to: "/chat/$threadId", params: { threadId: t.id } });
  };

  const handleDelete = (id: string) => {
    const remaining = threads.filter((t) => t.id !== id);
    deleteThread(id);
    if (path.endsWith(id)) {
      if (remaining[0]) {
        navigate({ to: "/chat/$threadId", params: { threadId: remaining[0].id }, replace: true });
      } else {
        const t = createThread(actor.id);
        navigate({ to: "/chat/$threadId", params: { threadId: t.id }, replace: true });
      }
    }
  };

  return (
    <div className="flex h-[calc(100vh-3rem)] w-full">
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Bot className="h-4 w-4" /> AI Assistant
          </div>
          <button
            onClick={handleNew}
            className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            aria-label="New chat"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" /> New
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-2">
          {threads.length === 0 && (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">No conversations yet.</p>
          )}
          <ul className="space-y-1">
            {threads.map((t) => {
              const active = path === `/chat/${t.id}`;
              return (
                <li key={t.id} className={cn(
                  "group flex items-center gap-1 rounded-md px-2 py-1.5 text-sm",
                  active ? "bg-accent" : "hover:bg-muted/60",
                )}>
                  <Link
                    to="/chat/$threadId"
                    params={{ threadId: t.id }}
                    className="flex-1 truncate"
                  >
                    {t.title || "New chat"}
                  </Link>
                  <button
                    onClick={() => handleDelete(t.id)}
                    aria-label="Delete chat"
                    className="rounded p-1 text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t px-3 py-2 text-[11px] text-muted-foreground">
          <Link
            to="/chat/audit"
            className={cn(
              "mb-2 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-muted/60",
              path === "/chat/audit" && "bg-accent text-foreground",
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Export audit log
          </Link>
          Signed in as <span className="font-medium text-foreground">{actor.name}</span>
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <Outlet />
      </div>
    </div>
  );
}
