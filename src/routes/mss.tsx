import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import {
  Users, CheckCircle2, XCircle, Clock, CalendarDays, TrendingUp,
  AlertTriangle, Sparkles, ChevronRight, MessageSquare, Wallet, BarChart3,
  ThumbsUp, FileSignature, CircleDollarSign, ClipboardList,
} from "lucide-react";
import { useCurrentActor } from "@/lib/currentActor";

export const Route = createFileRoute("/mss")({
  head: () => ({
    meta: [
      { title: "Manager Self Service · OnCloud HCM" },
      { name: "description", content: "Manager portal — approve leave, claims, timesheets and review your team at a glance." },
      { property: "og:title", content: "Manager Self Service · OnCloud HCM" },
      { property: "og:description", content: "Approvals, team roster, attendance and performance for your reportees." },
    ],
  }),
  component: MSS,
});

const team = [
  { n: "Anjali Reddy",    role: "QA Engineer",          status: "Present",   today: "09:18",  flag: null as null | "late" | "leave" | "wfh" },
  { n: "Mohammed Aslam",  role: "Machine Operator",     status: "On leave",  today: "—",      flag: "leave" },
  { n: "Rohan Bose",      role: "Production Supervisor",status: "Present",   today: "09:42",  flag: null },
  { n: "Vikram Singh",    role: "Production Lead",      status: "Late",      today: "10:24",  flag: "late" },
  { n: "Sneha Iyer",      role: "UX Designer",          status: "WFH",       today: "09:05",  flag: "wfh" },
  { n: "Rahul Sharma",    role: "Logistics Coord.",     status: "Present",   today: "09:33",  flag: null },
];

const approvals = [
  { id: "L-2041", who: "Anjali Reddy",   kind: "Leave",     detail: "Earned · 12–16 Oct (5d) · Family wedding", amount: null,        urgent: true },
  { id: "C-1188", who: "Rohan Bose",     kind: "Claim",     detail: "Travel · Pune ↔ Mumbai · 02 Oct",          amount: "₹4,820",    urgent: false },
  { id: "T-7733", who: "Sneha Iyer",     kind: "Timesheet", detail: "Week 40 · 42h logged",                     amount: null,        urgent: false },
  { id: "L-2042", who: "Mohammed Aslam", kind: "Leave",     detail: "Sick · 09 Oct · Medical certificate",      amount: null,        urgent: true },
  { id: "C-1189", who: "Vikram Singh",   kind: "Claim",     detail: "Telecom · Sep",                            amount: "₹1,500",    urgent: false },
];

const performance = [
  { n: "Anjali Reddy",   goal: "Reduce defect escape rate",   pct: 78 },
  { n: "Rohan Bose",     goal: "Line OEE > 82%",              pct: 64 },
  { n: "Sneha Iyer",     goal: "Ship Design System v2",       pct: 91 },
  { n: "Rahul Sharma",   goal: "Cut last-mile cost 8%",       pct: 42 },
];

function MSS() {
  const me = useCurrentActor();
  const [resolved, setResolved] = useState<Record<string, "approved" | "rejected">>({});
  const visible = approvals.filter((a) => !resolved[a.id]);
  const pending = visible.length;
  const urgent = visible.filter((a) => a.urgent).length;
  function approveAllSafe() {
    const safe = visible.filter((a) => !a.urgent);
    if (safe.length === 0) { toast("No routine approvals to clear — all remaining are urgent"); return; }
    setResolved((p) => ({ ...p, ...Object.fromEntries(safe.map((a) => [a.id, "approved" as const])) }));
    toast.success(`Approved ${safe.length} routine request${safe.length === 1 ? "" : "s"}`);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manager portal · your team"
        title={`Hi ${me.name.split(" ")[0]}, ${pending} approvals waiting`}
        description="Review leave, claims and timesheets, and keep an eye on your team's attendance and goals."
        actions={
          <>
            <Link to="/mss/dsr" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:border-ai/50 hover:text-ai">
              <ClipboardList className="h-4 w-4" /> DSR review
            </Link>
            <Link to="/action-center" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:border-ai/50 hover:text-ai">
              <MessageSquare className="h-4 w-4" /> Action center
            </Link>
            <button onClick={approveAllSafe} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow">
              <ThumbsUp className="h-4 w-4" /> Approve all safe
            </button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Direct reports" value={String(team.length)} icon={<Users className="h-5 w-5" />} accent="ai" footer="2 functions" />
        <StatCard label="Pending approvals" value={String(pending)} icon={<FileSignature className="h-5 w-5" />} accent="warning" footer={`${urgent} urgent`} />
        <StatCard label="Present today" value={`${team.filter((t) => t.status === "Present" || t.status === "WFH").length} / ${team.length}`} icon={<CheckCircle2 className="h-5 w-5" />} accent="success" footer="1 on leave · 1 late" />
        <StatCard label="Goal attainment" value="69%" delta={4} icon={<TrendingUp className="h-5 w-5" />} footer="Q3 average" />
      </div>

      {/* Approvals queue */}
      <section className="rounded-2xl border border-border bg-card shadow-card">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <FileSignature className="h-4 w-4 text-ai" />
            <h2 className="font-display text-base font-semibold">Approval queue</h2>
            <span className="text-xs text-muted-foreground">· {urgent} urgent · {pending - urgent} routine</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => toast(`AI summary: ${pending} pending (${urgent} urgent). Routine items are safe to bulk-approve.`)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium hover:border-ai/50 hover:text-ai">
              <Sparkles className="h-3.5 w-3.5" /> AI summarise
            </button>
          </div>
        </header>
        {visible.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">Inbox zero — all approvals cleared.</div>
        ) : (
        <ul className="divide-y divide-border">
          {visible.map((a) => (
            <li key={a.id} className="grid items-center gap-3 px-5 py-3 md:grid-cols-[auto_1.2fr_2fr_auto_auto_auto]">
              <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-semibold uppercase tracking-wider ${a.urgent ? "bg-warning/20 text-warning-foreground" : "bg-secondary text-muted-foreground"}`}>
                {a.urgent && <AlertTriangle className="h-3 w-3" />}{a.kind}
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{a.who}</div>
                <div className="font-mono text-[11px] text-muted-foreground">{a.id}</div>
              </div>
              <div className="text-sm text-muted-foreground">{a.detail}</div>
              <div className="font-display text-sm tabular-nums">{a.amount ?? "—"}</div>
              <button onClick={() => { setResolved((p) => ({ ...p, [a.id]: "approved" })); toast.success(`Approved ${a.kind} for ${a.who}`); }} className="inline-flex h-8 items-center gap-1 rounded-md bg-success/15 px-2.5 text-xs font-medium text-success-foreground hover:bg-success/25">
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </button>
              <button onClick={() => { setResolved((p) => ({ ...p, [a.id]: "rejected" })); toast(`Rejected ${a.kind} for ${a.who}`); }} className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground hover:border-destructive/50 hover:text-destructive">
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
            </li>
          ))}
        </ul>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Team roster */}
        <section className="rounded-2xl border border-border bg-card shadow-card lg:col-span-2">
          <header className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="font-display text-base font-semibold">Team today</h2>
            <Link to="/attendance" className="text-xs font-medium text-ai hover:underline">Live attendance →</Link>
          </header>
          <ul className="divide-y divide-border">
            {team.map((t) => {
              const tone =
                t.flag === "late" ? "bg-warning/20 text-warning-foreground"
                : t.flag === "leave" ? "bg-destructive/10 text-destructive"
                : t.flag === "wfh" ? "bg-ai/10 text-ai"
                : "bg-success/15 text-success-foreground";
              return (
                <li key={t.n} className="flex items-center gap-3 px-5 py-3">
                  <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-ai text-[11px] font-semibold text-white">
                    {t.n.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{t.n}</div>
                    <div className="truncate text-xs text-muted-foreground">{t.role}</div>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tone}`}>{t.status}</span>
                  <span className="w-14 text-right font-mono text-xs tabular-nums text-muted-foreground">{t.today}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </li>
              );
            })}
          </ul>
        </section>

        {/* Performance snapshot */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <header className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Goal attainment</h2>
            <Link to="/performance" className="text-xs font-medium text-ai hover:underline">Open →</Link>
          </header>
          <ul className="mt-4 space-y-3">
            {performance.map((p) => (
              <li key={p.n}>
                <div className="flex items-baseline justify-between text-sm">
                  <div className="min-w-0 truncate">
                    <span className="font-medium">{p.n}</span>
                    <span className="ml-1 text-muted-foreground">· {p.goal}</span>
                  </div>
                  <span className="font-display tabular-nums">{p.pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${p.pct >= 75 ? "bg-success" : p.pct >= 50 ? "bg-gradient-ai" : "bg-warning"}`} style={{ width: `${p.pct}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <button onClick={() => toast.success("1:1 prep doc drafted with goal progress and talking points")} className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:border-ai/50 hover:text-ai">
            <BarChart3 className="h-3.5 w-3.5" /> Run 1:1 prep
          </button>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Quick actions */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <h2 className="font-display text-base font-semibold">Quick actions</h2>
          <div className="mt-4 grid gap-2">
            <QuickAction to="/leave" icon={CalendarDays} label="View team leave calendar" />
            <QuickAction to="/attendance" icon={Clock} label="Regularise attendance" />
            <QuickAction to="/payroll" icon={Wallet} label="Approve variable pay" />
            <QuickAction to="/performance" icon={TrendingUp} label="Schedule 1:1" />
            <QuickAction to="/mss/dsr" icon={ClipboardList} label="Review team daily status reports" />
            <QuickAction to="/action-center" icon={CircleDollarSign} label="Review reimbursements" />
          </div>
        </section>

        {/* AI nudges */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card lg:col-span-2">
          <header className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">AI nudges for you</h2>
            <span className="rounded-full bg-ai/10 px-2 py-0.5 text-[10px] font-medium text-ai">3 today</span>
          </header>
          <ul className="mt-4 space-y-3 text-sm">
            <Nudge tone="warning" title="Vikram's late streak"
              body="Late by >30 min on 3 of last 5 days. Consider a quick check-in before it affects line OEE." />
            <Nudge tone="ai" title="Anjali — promotion window opens"
              body="Goal attainment 78% across two cycles. Eligible for L4 → L5 review in November." />
            <Nudge tone="success" title="Sneha shipped Design System v2"
              body="Public recognition recommended — celebrate in next team standup." />
          </ul>
        </section>
      </div>

      <p className="text-[11px] text-muted-foreground">
        Manager actions are prototype-only. In production, every approval is signed by the logged-in manager and recorded in the audit log.
      </p>
    </div>
  );
}

function QuickAction({ to, icon: Icon, label }: { to: string; icon: typeof Users; label: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-lg border border-border bg-background/40 px-3 py-2.5 text-sm hover:border-ai/50 hover:text-ai">
      <Icon className="h-4 w-4 text-ai" />
      <span className="flex-1">{label}</span>
      <ChevronRight className="h-4 w-4 text-muted-foreground" />
    </Link>
  );
}

function Nudge({ tone, title, body }: { tone: "ai" | "warning" | "success"; title: string; body: string }) {
  const map = {
    ai: "border-ai/30 bg-ai/5",
    warning: "border-warning/30 bg-warning/10",
    success: "border-success/30 bg-success/10",
  } as const;
  return (
    <li className={`rounded-lg border ${map[tone]} px-3 py-2.5`}>
      <div className="flex items-center gap-1.5 text-sm font-medium">
        <Sparkles className="h-3.5 w-3.5 text-ai" /> {title}
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{body}</p>
    </li>
  );
}
