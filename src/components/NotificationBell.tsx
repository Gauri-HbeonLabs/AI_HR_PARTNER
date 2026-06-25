import { useEffect, useRef } from "react";
import { Bell, CheckCheck, ShieldCheck, CheckCircle2, XCircle, FileText, FileCheck2, FileX2 } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link } from "@tanstack/react-router";
import {
  type AppNotification,
  type NotificationKind,
  markAllRead,
  pushNotification,
  useNotifications,
  visibleTo,
} from "@/lib/notificationsStore";
import { listAssignments, type Assignment } from "@/lib/agenticStore";
import { useCurrentActor } from "@/lib/currentActor";
import { shouldDeliver, type EventKey } from "@/lib/contactPrefsStore";

const KIND_ICON: Record<NotificationKind, React.ComponentType<{ className?: string }>> = {
  ai_submission_pending: ShieldCheck,
  verification_approved: CheckCircle2,
  verification_rejected: XCircle,
  dsr_submitted: FileText,
  dsr_approved: FileCheck2,
  dsr_rejected: FileX2,
};

const KIND_TONE: Record<NotificationKind, string> = {
  ai_submission_pending: "text-warning",
  verification_approved: "text-success",
  verification_rejected: "text-destructive",
  dsr_submitted: "text-warning",
  dsr_approved: "text-success",
  dsr_rejected: "text-destructive",
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.round(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}

// Detects state changes coming from outside this tab (e.g. external MCP
// agents calling submit_result on the server, or another browser tab),
// and emits notifications so the bell stays accurate.
function useRemoteAssignmentWatcher() {
  const seen = useRef<Map<string, Assignment["status"]> | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Prime the snapshot without firing toasts for pre-existing state.
    seen.current = new Map(listAssignments().map((a) => [a.id, a.status]));
    const tick = () => {
      const map = seen.current!;
      for (const a of listAssignments()) {
        const prev = map.get(a.id);
        if (prev === a.status) continue;
        map.set(a.id, a.status);
        if (prev == null) continue; // brand-new task, not a state change
        if (a.status === "submitted" && a.assigneeKind === "agent") {
          pushNotification({
            kind: "ai_submission_pending",
            title: "AI submission pending verification",
            body: `${a.assigneeName} submitted “${a.title}”${a.project ? ` · ${a.project}` : ""}`,
            assignmentId: a.id,
            dedupeKey: `${a.id}:submitted`,
          });
        } else if (a.status === "verified" || a.status === "rejected") {
          pushNotification({
            kind: a.status === "verified" ? "verification_approved" : "verification_rejected",
            title: a.status === "verified" ? "Verification approved" : "Verification rejected",
            body: `${a.reviewedBy ?? "Reviewer"} ${a.status === "verified" ? "approved" : "rejected"} “${a.title}”`,
            assignmentId: a.id,
            dedupeKey: `${a.id}:${a.status}`,
          });
        }
      }
    };
    const handle = window.setInterval(tick, 5000);
    return () => window.clearInterval(handle);
  }, []);
}

// Surfaces a sonner toast for any notification that lands while the app
// is open. Skips the initial mount so we don't replay history.
function useToastOnNew(items: AppNotification[]) {
  const lastId = useRef<string | null>(null);
  const primed = useRef(false);
  useEffect(() => {
    const top = items[0];
    if (!top) return;
    if (!primed.current) {
      primed.current = true;
      lastId.current = top.id;
      return;
    }
    if (top.id === lastId.current) return;
    lastId.current = top.id;
    const opts = { description: top.body } as const;
    if (top.kind === "verification_approved" || top.kind === "dsr_approved") toast.success(top.title, opts);
    else if (top.kind === "verification_rejected" || top.kind === "dsr_rejected") toast.error(top.title, opts);
    else toast.warning(top.title, opts);
  }, [items]);
}

export function NotificationBell() {
  useRemoteAssignmentWatcher();
  const actor = useCurrentActor();
  const { items: rawItems } = useNotifications();
  // Scope feed to the current actor: respect audience targeting + their bell prefs.
  const items = visibleTo(rawItems, actor.id).filter((n) =>
    shouldDeliver(actor.id, "bell", n.kind as EventKey),
  );
  const unread = items.filter((n) => !n.read).length;
  useToastOnNew(items);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
          className="relative grid h-9 w-9 place-items-center rounded-md hover:bg-secondary"
        >
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-ai px-1 text-[10px] font-semibold leading-none text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-semibold">Notifications</span>
            {unread > 0 && <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{unread} new</Badge>}
          </div>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={markAllRead} disabled={unread === 0}>
            <CheckCheck className="mr-1 h-3.5 w-3.5" /> Mark all read
          </Button>
        </div>
        <div className="max-h-96 overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">No notifications yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => {
                const Icon = KIND_ICON[n.kind];
                const isDsr = n.kind === "dsr_submitted" || n.kind === "dsr_approved" || n.kind === "dsr_rejected";
                const href = isDsr ? "/auto-dsr" : n.assignmentId ? "/agentic/projects" : null;
                const Wrap: React.ElementType = href ? Link : "div";
                const wrapProps = href ? { to: href as "/auto-dsr" | "/agentic/projects" } : {};
                return (
                  <li key={n.id} className={n.read ? "" : "bg-warning/5"}>
                    <Wrap
                      {...wrapProps}
                      className="flex items-start gap-3 px-4 py-3 hover:bg-secondary/60"
                    >
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${KIND_TONE[n.kind]}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-medium">{n.title}</p>
                          {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ai" />}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                        <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground/70">{timeAgo(n.createdAt)}</p>
                      </div>
                    </Wrap>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="border-t border-border px-4 py-2 text-right">
          <Link to="/agentic/projects" className="text-xs font-medium text-primary hover:underline">
            Open project board →
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
