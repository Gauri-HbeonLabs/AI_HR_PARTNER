import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Sparkles, Brain, AlertTriangle, TrendingUp, Users, Clock, Wallet,
  ArrowRight, CheckCircle2, Activity, Zap, FileCheck2, Info, Inbox,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  RadialBarChart, RadialBar, PolarAngleAxis,
} from "recharts";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { aiCeoStore, useAiCeo } from "@/lib/aiCeoStore";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI CEO · OnCloud HCM" },
      { name: "description", content: "Autonomous governance dashboard for Indian MSMEs." },
    ],
  }),
  component: Dashboard,
});

const velocity = [
  { d: "Mon", planned: 42, actual: 38 },
  { d: "Tue", planned: 48, actual: 51 },
  { d: "Wed", planned: 50, actual: 47 },
  { d: "Thu", planned: 55, actual: 58 },
  { d: "Fri", planned: 60, actual: 56 },
  { d: "Sat", planned: 35, actual: 39 },
  { d: "Sun", planned: 20, actual: 22 },
];


const TONE_CHIP: Record<string, { wrap: string; Icon: any }> = {
  warning: { wrap: "bg-warning/15 text-warning-foreground border-warning/30", Icon: AlertTriangle },
  success: { wrap: "bg-success/15 text-success-foreground border-success/30", Icon: CheckCircle2 },
  ai: { wrap: "bg-ai/10 text-ai border-ai/30", Icon: Brain },
  info: { wrap: "bg-secondary text-muted-foreground border-border", Icon: Info },
};

function Dashboard() {
  const stats = useAiCeo((s) => s.stats);
  const signals = useAiCeo((s) => s.signals);
  const complianceScore = useAiCeo((s) => s.complianceScore);
  const complianceItems = useAiCeo((s) => s.complianceItems);
  const criticalPath = useAiCeo((s) => s.criticalPath);
  const activity = useAiCeo((s) => s.activity);
  const selectedId = useAiCeo((s) => s.selectedSignalId);
  const selected = signals.find((s) => s.id === selectedId) ?? null;
  const targets = new Set<string>(selected?.targets ?? []);
  const has = (k: string) => targets.has(k);
  const ring = (active: boolean) =>
    active ? "ring-2 ring-ai ring-offset-2 ring-offset-background shadow-glow transition-shadow" : "transition-shadow";

  const pending = signals.filter((s) => s.status === "pending");
  const display = pending.length > 0 ? pending.slice(0, 3) : signals.slice(-3);
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="AI CEO · Live"
        title="Good morning, Priya."
        description="Your digital chief of staff has reviewed 1,284 signals overnight across HR, Payroll and Projects."
        actions={
          <>
            <Link to="/action-center" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary">
              <Inbox className="h-4 w-4" /> Action center
              {pending.length > 0 && <span className="ml-1 rounded-full bg-ai/15 px-1.5 text-[10px] font-semibold text-ai">{pending.length}</span>}
            </Link>
            <button onClick={() => { aiCeoStore.reset(); toast.success("Scenario reset — fresh signals seeded"); }} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow">
              <Sparkles className="h-4 w-4" /> Run scenario
            </button>
          </>
        }
      />

      {selected && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-ai/40 bg-ai/5 px-4 py-3 text-sm shadow-card"
        >
          <span className="inline-flex items-center gap-1.5 rounded-md bg-ai/15 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ai">
            <Brain className="h-3 w-3" /> Highlighting
          </span>
          <span className="font-medium">{selected.title}</span>
          <span className="text-muted-foreground">— {selected.targetLabels.length} widget{selected.targetLabels.length === 1 ? "" : "s"} affected</span>
          <div className="ml-auto flex items-center gap-2">
            {selected.status === "pending" && (
              <button
                onClick={() => aiCeoStore.apply(selected.id)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-xs font-medium text-white shadow-glow"
              >
                <Sparkles className="h-3.5 w-3.5" /> Apply
              </button>
            )}
            <button
              onClick={() => aiCeoStore.selectSignal(null)}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-secondary"
            >
              Clear
            </button>
          </div>
        </motion.div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className={`rounded-2xl ${ring(has("stat-workforce"))}`}><StatCard label="Active workforce" value={String(stats.workforce)} delta={4.2} icon={<Users className="h-5 w-5" />} accent="ai" footer="vs. last week" /></div>
        <div className={`rounded-2xl ${ring(has("stat-onfloor"))}`}><StatCard label="On-floor now" value={String(stats.onFloor)} delta={-1.8} icon={<Clock className="h-5 w-5" />} footer={`${stats.onFloorPct}% of expected`} /></div>
        <div className={`rounded-2xl ${ring(has("stat-payroll"))}`}><StatCard label="Payroll (Sep)" value={`₹${stats.payrollLakh.toFixed(1)}L`} delta={3.6} icon={<Wallet className="h-5 w-5" />} accent="success" footer="Locked & verified" /></div>
        <div className={`rounded-2xl ${ring(has("stat-compliance"))}`}><StatCard label="Open compliance items" value={String(stats.openCompliance)} delta={-25} icon={<FileCheck2 className="h-5 w-5" />} accent="warning" footer="ECR · TDS · ESI" /></div>
      </div>

      {/* AI CEO insight rail */}
      <motion.section
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
        className="relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-gradient-ai opacity-20 blur-3xl" />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-ai/10 px-2.5 py-1 text-xs font-medium text-ai">
              <Brain className="h-3.5 w-3.5" /> AI CEO · Perception → Reasoning → Action
            </div>
            <h2 className="mt-3 font-display text-xl font-semibold">
              {pending.length > 0 ? `${pending.length} strategic signal${pending.length === 1 ? "" : "s"} require your judgement` : "All caught up — no pending signals"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Routine actions auto-resolved overnight: 12 meetings rescheduled, 41 standup blockers assigned, 6 OT approvals routed.</p>
          </div>
          <Link to="/action-center" className="hidden items-center gap-1 text-sm font-medium text-ai hover:underline md:inline-flex">
            Open Action Center <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-5 grid gap-3 lg:grid-cols-3">
          {display.map((it) => {
            const t = TONE_CHIP[it.tone];
            return (
              <div key={it.id} className="group flex flex-col gap-3 rounded-xl border border-border bg-background/50 p-4 transition hover:border-ai/40 hover:shadow-glow">
                <div className="flex items-center justify-between">
                  <div className={`inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${t.wrap}`}>
                    <t.Icon className="h-3 w-3" /> {it.tone.toUpperCase()}
                  </div>
                  {it.status !== "pending" && (
                    <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{it.status}</span>
                  )}
                </div>
                <div className="font-medium leading-tight text-foreground">{it.title}</div>
                <p className="text-sm text-muted-foreground">{it.body}</p>
                <div className="mt-auto flex items-center gap-2 pt-2">
                  {it.status === "pending" ? (
                    <>
                      <button onClick={() => aiCeoStore.apply(it.id)} className="text-xs font-medium text-ai hover:underline">Apply suggestion</button>
                      <span className="text-xs text-muted-foreground">·</span>
                      <button onClick={() => aiCeoStore.dismiss(it.id)} className="text-xs text-muted-foreground hover:text-foreground">Dismiss</button>
                      <Link to="/action-center" className="ml-auto text-xs text-muted-foreground hover:text-foreground">Inspect →</Link>
                    </>
                  ) : (
                    <Link to="/action-center" className="ml-auto text-xs text-ai hover:underline">View in action center →</Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Velocity chart */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-2">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Project Velocity</div>
              <h3 className="mt-1 font-display text-lg font-semibold">Planned vs delivered story points</h3>
            </div>
            <div className="flex gap-3 text-xs">
              <Legend dot="bg-muted-foreground/60" label="Planned" />
              <Legend dot="bg-ai" label="Delivered" />
            </div>
          </div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={velocity} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="p" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="oklch(0.62 0.22 295)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="oklch(0.62 0.22 295)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="a" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="oklch(0.5 0.04 260)" stopOpacity={0.15} />
                    <stop offset="100%" stopColor="oklch(0.5 0.04 260)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.01 250)" vertical={false} />
                <XAxis dataKey="d" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                />
                <Area type="monotone" dataKey="planned" stroke="oklch(0.5 0.04 260)" strokeWidth={2} strokeDasharray="4 4" fill="url(#a)" />
                <Area type="monotone" dataKey="actual" stroke="oklch(0.62 0.22 295)" strokeWidth={2.5} fill="url(#p)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={`rounded-2xl border border-border bg-card p-6 shadow-card ${ring(has("compliance-gauge"))}`}>
          <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">2025 Labour Code</div>
          <h3 className="mt-1 font-display text-lg font-semibold">Compliance health</h3>
          <div className="relative mx-auto mt-2 h-44 w-44">
            <ResponsiveContainer>
              <RadialBarChart innerRadius="75%" outerRadius="100%" startAngle={90} endAngle={-270}
                data={[{ name: "score", value: complianceScore, fill: "oklch(0.62 0.22 295)" }]}>
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar dataKey="value" cornerRadius={20} background={{ fill: "oklch(0.96 0.01 250)" }} />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="text-center">
                <div className="font-display text-3xl font-semibold text-gradient-ai">{complianceScore}</div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">of 100</div>
              </div>
            </div>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {complianceItems.map(({ key, ok }) => {
              const itemActive = has(`compliance-item:${key}`);
              return (
                <li key={key} className={`flex items-center justify-between rounded-md px-3 py-1.5 ${itemActive ? "bg-ai/10 ring-1 ring-ai/40" : "bg-secondary/40"}`}>
                  <span className={itemActive ? "font-medium text-ai" : "text-muted-foreground"}>{key}</span>
                  {ok ? <CheckCircle2 className="h-4 w-4 text-success" /> : <AlertTriangle className="h-4 w-4 text-warning" />}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Activity feed */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className={`rounded-2xl border border-border bg-card p-6 shadow-card ${ring(has("activity"))}`}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold">Agent activity</h3>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Activity className="h-3 w-3 text-success" /> Live</span>
          </div>
          <ul className="mt-4 space-y-3">
            {activity.slice(0, 6).map((x) => (
              <li key={x.id} className="flex items-start gap-3 rounded-lg p-2 hover:bg-secondary/50">
                <div className="mt-0.5 grid h-7 w-7 place-items-center rounded-md bg-gradient-ai text-white"><Zap className="h-3.5 w-3.5" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">{x.a}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{x.t} ago</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{x.m}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className={`rounded-2xl border border-border bg-card p-6 shadow-card ${ring(has("critical-path"))}`}>
          <h3 className="font-display text-lg font-semibold">Critical path · Project Omega</h3>
          <p className="text-sm text-muted-foreground">Predictive risk score recalculated 8 minutes ago.</p>
          <div className="mt-5 space-y-4">
            {criticalPath.map((r) => {
              const rowActive = has(`critical-path:${r.name}`);
              return (
                <div key={r.name} className={rowActive ? "rounded-md bg-ai/10 p-2 ring-1 ring-ai/40" : ""}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <div>
                      <span className={rowActive ? "font-semibold text-ai" : "font-medium"}>{r.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{r.owner}</span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">{r.pct}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-secondary">
                    <div className={`h-full rounded-full ${r.risk === "high" ? "bg-destructive" : r.risk === "med" ? "bg-warning" : "bg-gradient-ai"}`}
                      style={{ width: `${Math.max(r.pct, 4)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
      <span className={`h-2 w-2 rounded-full ${dot}`} />{label}
    </span>
  );
}
