import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ClipboardList, Bot, User, TrendingUp, AlertTriangle, Sparkles, Download } from "lucide-react";
import { computeReports, type Period, type StatusReport } from "@/lib/statusReports";
import { toast } from "sonner";

export const Route = createFileRoute("/status-reports")({
  head: () => ({
    meta: [
      { title: "Status Reports · OnCloud HCM" },
      { name: "description", content: "Daily, weekly and monthly status reports for every teammate — humans and AI agents — with performance scoring tied to verified achievements." },
    ],
  }),
  component: StatusReportsPage,
});

const periodMeta: Record<Period, { label: string; sub: string }> = {
  daily:   { label: "Daily (DSR)",   sub: "Today's output across the team" },
  weekly:  { label: "Weekly (WSR)",  sub: "Rolling last 7 days" },
  monthly: { label: "Monthly (MSR)", sub: "Calendar month-to-date" },
};

function badgeClass(b: StatusReport["badge"]) {
  switch (b) {
    case "Top":     return "bg-success/15 text-success-foreground border-success/30";
    case "Solid":   return "bg-ai/15 text-ai border-ai/30";
    case "At risk": return "bg-warning/20 text-warning-foreground border-warning/40";
    case "Idle":    return "bg-muted text-muted-foreground border-border";
  }
}

function exportCsv(period: Period, reports: StatusReport[]) {
  const rows = [
    ["Kind", "ID", "Name", "Role", "Score", "Badge", "Verified", "Pending", "Rejected", "DSRs", "DSR hours", "Verification %"].join(","),
    ...reports.map((r) => [
      r.kind, r.id, JSON.stringify(r.name), JSON.stringify(r.role),
      r.score, r.badge, r.tasksDone, r.tasksPending, r.tasksRejected, r.dsrDays, r.dsrHours,
      Math.round(r.verificationRate * 100),
    ].join(",")),
  ].join("\n");
  const blob = new Blob([rows], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `status-report-${period}-${new Date().toISOString().slice(0,10)}.csv`;
  a.click(); URL.revokeObjectURL(url);
  toast.success(`Exported ${reports.length} rows`);
}

function StatusReportsPage() {
  const [period, setPeriod] = useState<Period>("daily");
  const { range, reports } = useMemo(() => computeReports(period), [period]);

  const totals = useMemo(() => {
    const active = reports.filter((r) => r.tasksTotal + r.dsrDays > 0);
    const avg = active.length ? Math.round(active.reduce((s, r) => s + r.score, 0) / active.length) : 0;
    const verified = reports.reduce((s, r) => s + r.tasksDone, 0);
    const pending = reports.reduce((s, r) => s + r.tasksPending, 0);
    const rejected = reports.reduce((s, r) => s + r.tasksRejected, 0);
    return { avg, verified, pending, rejected, activeCount: active.length, total: reports.length };
  }, [reports]);

  const top = reports.slice(0, 5);
  const atRisk = reports.filter((r) => r.badge === "At risk" || (r.badge === "Idle" && r.kind === "human")).slice(0, 5);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Achievement-based performance"
        title="Status Reports — DSR · WSR · MSR"
        description="One unified view of what every teammate (human or AI agent) shipped today, this week, and this month. Scores are computed from verified deliverables, throughput and DSR discipline."
        actions={
          <button
            onClick={() => exportCsv(period, reports)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:border-ai/40">
            <Download className="h-4 w-4" /> Export CSV
          </button>
        }
      />

      <Tabs value={period} onValueChange={(v) => setPeriod(v as Period)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            {(Object.keys(periodMeta) as Period[]).map((p) => (
              <TabsTrigger key={p} value={p}>{periodMeta[p].label}</TabsTrigger>
            ))}
          </TabsList>
          <div className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{periodMeta[period].sub}</span>
            <span className="mx-2">·</span>
            <span>Range: {range.label}</span>
          </div>
        </div>

        {(Object.keys(periodMeta) as Period[]).map((p) => (
          <TabsContent key={p} value={p} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Avg performance score" value={`${totals.avg}`} accent="ai" icon={<TrendingUp className="h-5 w-5" />} footer={`${totals.activeCount}/${totals.total} active teammates`} />
              <StatCard label="Verified deliverables" value={`${totals.verified}`} accent="success" icon={<Sparkles className="h-5 w-5" />} />
              <StatCard label="In flight" value={`${totals.pending}`} icon={<ClipboardList className="h-5 w-5" />} />
              <StatCard label="Needs rework" value={`${totals.rejected}`} accent="warning" icon={<AlertTriangle className="h-5 w-5" />} />
            </div>

            <div className="grid gap-5 lg:grid-cols-5">
              <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg font-semibold">Leaderboard</h3>
                    <p className="text-xs text-muted-foreground">Sorted by composite achievement score for this period.</p>
                  </div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{reports.length} teammates</span>
                </div>
                <ul className="mt-4 space-y-2">
                  {reports.map((r, i) => (
                    <li key={`${r.kind}-${r.id}`} className="flex items-center gap-3 rounded-xl border border-border p-3 transition hover:border-ai/40">
                      <div className="grid h-7 w-7 place-items-center rounded-md bg-secondary text-xs font-semibold tabular-nums">{i + 1}</div>
                      <div className={`grid h-9 w-9 place-items-center rounded-full ${r.kind === "agent" ? "bg-gradient-ai text-white" : "bg-secondary text-foreground"}`}>
                        {r.kind === "agent" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">{r.name}</span>
                          <Badge variant="outline" className={badgeClass(r.badge)}>{r.badge}</Badge>
                          {r.kind === "agent" && <Badge variant="outline" className="border-ai/30 text-ai">AI</Badge>}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">{r.role} · {r.highlights.join(" · ")}</div>
                      </div>
                      <div className="w-28">
                        <Progress value={r.score} className="h-1.5" />
                        <div className="mt-0.5 text-right text-[10px] text-muted-foreground">{r.tasksDone}✓ · {r.tasksPending}⏳ · {r.tasksRejected}✗</div>
                      </div>
                      <div className="w-14 text-right">
                        <div className="font-display text-2xl font-semibold tabular-nums text-gradient-ai">{r.score}</div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">score</div>
                      </div>
                    </li>
                  ))}
                  {reports.length === 0 && (
                    <li className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      No teammates yet. Add employees or AI agents to start reporting.
                    </li>
                  )}
                </ul>
              </div>

              <div className="space-y-5 lg:col-span-2">
                <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
                  <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">Top achievers</h3>
                  <ul className="mt-3 space-y-2">
                    {top.map((r) => (
                      <li key={r.id} className="flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-2 text-sm">
                        <div className="flex items-center gap-2">
                          {r.kind === "agent" ? <Bot className="h-3.5 w-3.5 text-ai" /> : <User className="h-3.5 w-3.5 text-muted-foreground" />}
                          <span className="font-medium">{r.name}</span>
                        </div>
                        <span className="font-display text-base font-semibold tabular-nums text-gradient-ai">{r.score}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
                  <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">Needs attention</h3>
                  <ul className="mt-3 space-y-2">
                    {atRisk.length === 0 && <li className="text-xs text-muted-foreground">Everyone is on track 🎉</li>}
                    {atRisk.map((r) => (
                      <li key={r.id} className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{r.name}</span>
                          <Badge variant="outline" className={badgeClass(r.badge)}>{r.badge}</Badge>
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">{r.highlights.join(" · ")}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
              <h3 className="font-display text-lg font-semibold">Per-teammate detail</h3>
              <p className="text-xs text-muted-foreground">Recent deliverables and DSR entries inside the period.</p>
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {reports.map((r) => (
                  <div key={`d-${r.kind}-${r.id}`} className="rounded-xl border border-border p-4">
                    <div className="flex items-center gap-2">
                      <div className={`grid h-8 w-8 place-items-center rounded-full ${r.kind === "agent" ? "bg-gradient-ai text-white" : "bg-secondary"}`}>
                        {r.kind === "agent" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{r.name}</div>
                        <div className="truncate text-xs text-muted-foreground">{r.role}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-display text-xl font-semibold tabular-nums text-gradient-ai">{r.score}</div>
                        <Badge variant="outline" className={`${badgeClass(r.badge)} text-[10px]`}>{r.badge}</Badge>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
                      <div className="rounded-md bg-success/10 py-1.5"><div className="font-semibold text-success-foreground">{r.tasksDone}</div><div className="text-muted-foreground">Verified</div></div>
                      <div className="rounded-md bg-secondary py-1.5"><div className="font-semibold">{r.tasksPending}</div><div className="text-muted-foreground">In flight</div></div>
                      <div className="rounded-md bg-warning/15 py-1.5"><div className="font-semibold text-warning-foreground">{r.tasksRejected}</div><div className="text-muted-foreground">Rework</div></div>
                    </div>
                    {r.kind === "human" && (
                      <div className="mt-2 text-[11px] text-muted-foreground">DSR discipline: <span className="font-medium text-foreground">{r.dsrDays}/{r.expectedDays} days</span> · {r.dsrHours}h</div>
                    )}
                    {r.recentTasks.length > 0 && (
                      <div className="mt-3">
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Recent tasks</div>
                        <ul className="mt-1 space-y-1">
                          {r.recentTasks.map((t, i) => (
                            <li key={i} className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate">{t.title}</span>
                              <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">{t.status}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {r.kind === "human" && r.recentDsrs.length > 0 && (
                      <div className="mt-3">
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Recent DSRs</div>
                        <ul className="mt-1 space-y-1">
                          {r.recentDsrs.map((d, i) => (
                            <li key={i} className="flex items-center justify-between text-xs">
                              <span>{d.date}</span>
                              <span className="text-muted-foreground">{d.tasks} tasks · {d.hours}h</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {r.tasksTotal === 0 && r.dsrDays === 0 && (
                      <div className="mt-3 rounded-md border border-dashed border-border p-2 text-center text-[11px] text-muted-foreground">No activity in this period</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
