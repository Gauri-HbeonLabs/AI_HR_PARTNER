import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Target, TrendingUp, Gauge, Sparkles, ChevronRight, ArrowDownRight, CheckCircle2, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/goals")({
  head: () => ({
    meta: [
      { title: "KRA & KPI · OnCloud HCM" },
      { name: "description", content: "Cascade company OKRs into team KRAs and individual KPIs with live attainment tracking." },
    ],
  }),
  component: Goals,
});

// ---- Demo data: cascading goals ----

type Kpi = {
  id: string;
  name: string;
  metric: string;
  target: number;
  actual: number;
  unit: string;
  weight: number; // % within KRA
  trend: "up" | "down" | "flat";
};

type Kra = {
  id: string;
  title: string;
  owner: string;
  role: string;
  weight: number; // % of overall scorecard
  kpis: Kpi[];
};

type Pillar = {
  id: string;
  name: string;
  objective: string;
  sponsor: string;
  kras: Kra[];
};

const pillars: Pillar[] = [
  {
    id: "growth",
    name: "Profitable growth",
    objective: "Grow ARR 35% YoY while holding gross margin >70%",
    sponsor: "Diya Kapoor · CRO",
    kras: [
      {
        id: "k1",
        title: "Expand pipeline coverage",
        owner: "Rahul Sharma",
        role: "Sales Manager · West",
        weight: 30,
        kpis: [
          { id: "p1", name: "SQL volume", metric: "Sales-qualified leads", target: 240, actual: 196, unit: "", weight: 40, trend: "up" },
          { id: "p2", name: "Pipeline coverage", metric: "Pipeline / quota ratio", target: 4, actual: 3.2, unit: "x", weight: 30, trend: "flat" },
          { id: "p3", name: "Win rate", metric: "Closed-won / closed", target: 28, actual: 31, unit: "%", weight: 30, trend: "up" },
        ],
      },
      {
        id: "k2",
        title: "Net revenue retention",
        owner: "Priya Nair",
        role: "Customer Success Lead",
        weight: 25,
        kpis: [
          { id: "p4", name: "NRR", metric: "Net revenue retention", target: 118, actual: 112, unit: "%", weight: 60, trend: "up" },
          { id: "p5", name: "Logo churn", metric: "Annualized logo churn", target: 4, actual: 5.4, unit: "%", weight: 40, trend: "down" },
        ],
      },
    ],
  },
  {
    id: "ops",
    name: "Operational excellence",
    objective: "Cut cost-to-serve 12% via automation & quality",
    sponsor: "Vikram Singh · COO",
    kras: [
      {
        id: "k3",
        title: "Manufacturing throughput",
        owner: "Mohammed Aslam",
        role: "Plant Supervisor",
        weight: 20,
        kpis: [
          { id: "p6", name: "OEE", metric: "Overall equipment effectiveness", target: 85, actual: 81, unit: "%", weight: 50, trend: "up" },
          { id: "p7", name: "First-pass yield", metric: "Right-first-time", target: 96, actual: 94.2, unit: "%", weight: 50, trend: "flat" },
        ],
      },
      {
        id: "k4",
        title: "Service reliability",
        owner: "Aarav Mehta",
        role: "Lead Engineer · Platform",
        weight: 25,
        kpis: [
          { id: "p8", name: "Uptime", metric: "Production SLO", target: 99.95, actual: 99.97, unit: "%", weight: 60, trend: "up" },
          { id: "p9", name: "MTTR", metric: "Mean time to recover", target: 30, actual: 24, unit: "min", weight: 40, trend: "up" },
        ],
      },
    ],
  },
];

// ---- Helpers ----

function attainment(kpi: Kpi) {
  // Lower-is-better metrics: churn, MTTR
  const lowerBetter = /churn|MTTR/i.test(kpi.name) || kpi.id === "p9";
  const ratio = lowerBetter ? kpi.target / Math.max(kpi.actual, 0.0001) : kpi.actual / kpi.target;
  return Math.max(0, Math.min(1.5, ratio));
}

function kraScore(kra: Kra) {
  const totalW = kra.kpis.reduce((s, k) => s + k.weight, 0) || 1;
  const weighted = kra.kpis.reduce((s, k) => s + attainment(k) * k.weight, 0);
  return weighted / totalW;
}

function pillarScore(p: Pillar) {
  const totalW = p.kras.reduce((s, k) => s + k.weight, 0) || 1;
  return p.kras.reduce((s, k) => s + kraScore(k) * k.weight, 0) / totalW;
}

function pct(x: number) {
  return `${Math.round(x * 100)}%`;
}

function statusOf(att: number): { label: string; tone: "success" | "warning" | "destructive" | "ai" } {
  if (att >= 1.05) return { label: "Exceeding", tone: "ai" };
  if (att >= 0.9) return { label: "On track", tone: "success" };
  if (att >= 0.75) return { label: "At risk", tone: "warning" };
  return { label: "Off track", tone: "destructive" };
}

function Goals() {
  const [selectedPillar, setSelectedPillar] = useState<string>(pillars[0].id);
  const pillar = pillars.find((p) => p.id === selectedPillar)!;

  const overall = useMemo(() => {
    const allKpis = pillars.flatMap((p) => p.kras.flatMap((k) => k.kpis));
    const onTrack = allKpis.filter((k) => attainment(k) >= 0.9).length;
    const atRisk = allKpis.filter((k) => {
      const a = attainment(k);
      return a >= 0.75 && a < 0.9;
    }).length;
    const off = allKpis.filter((k) => attainment(k) < 0.75).length;
    const avg = allKpis.reduce((s, k) => s + attainment(k), 0) / allKpis.length;
    return { total: allKpis.length, onTrack, atRisk, off, avg };
  }, []);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="OKR · KRA · KPI cascade"
        title="Goals & Key Performance Indicators"
        description="Cascade company objectives into team KRAs and individual KPIs. Weighted attainment rolls up live."
        actions={
          <button onClick={() => toast.success("AI drafted 4 KPIs based on your KRAs — review in inspector")} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow">
            <Sparkles className="h-4 w-4" /> Generate KPIs with AI
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Overall attainment" value={pct(overall.avg)} delta={3.4} icon={<Gauge className="h-5 w-5" />} accent="ai" />
        <StatCard label="On-track KPIs" value={`${overall.onTrack}/${overall.total}`} icon={<CheckCircle2 className="h-5 w-5" />} accent="success" />
        <StatCard label="At-risk KPIs" value={`${overall.atRisk}`} icon={<AlertTriangle className="h-5 w-5" />} accent="warning" />
        <StatCard label="Off-track KPIs" value={`${overall.off}`} icon={<Target className="h-5 w-5" />} footer="Need intervention" />
      </div>

      {/* Cascade view */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Strategic pillars */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold">Strategic pillars</h3>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              FY26
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Company OKRs · sponsor-owned</p>
          <ul className="mt-4 space-y-2">
            {pillars.map((p) => {
              const score = pillarScore(p);
              const st = statusOf(score);
              const active = p.id === selectedPillar;
              return (
                <li key={p.id}>
                  <button
                    onClick={() => setSelectedPillar(p.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active ? "border-ai/50 bg-ai/5 shadow-glow" : "border-border hover:border-ai/30 hover:bg-secondary/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium">{p.name}</div>
                        <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{p.objective}</div>
                      </div>
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">{p.sponsor}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${toneClass(st.tone)}`}>
                        {pct(score)} · {st.label}
                      </span>
                    </div>
                    <ProgressBar value={score} tone={st.tone} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* KRAs in selected pillar */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-2">
          <div className="flex items-center gap-2">
            <ArrowDownRight className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-display text-lg font-semibold">Key Result Areas — {pillar.name}</h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Each KRA owner cascades weighted KPIs to their team.
          </p>

          <div className="mt-4 space-y-4">
            {pillar.kras.map((kra) => {
              const score = kraScore(kra);
              const st = statusOf(score);
              return (
                <div key={kra.id} className="rounded-xl border border-border">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/30 px-4 py-3">
                    <div className="min-w-0">
                      <div className="font-medium">{kra.title}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {kra.owner} · {kra.role} · weight {kra.weight}%
                      </div>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${toneClass(st.tone)}`}>
                      {pct(score)} · {st.label}
                    </span>
                  </div>
                  <div className="divide-y divide-border">
                    {kra.kpis.map((k) => {
                      const att = attainment(k);
                      const st2 = statusOf(att);
                      return (
                        <div key={k.id} className="grid grid-cols-12 items-center gap-3 px-4 py-3">
                          <div className="col-span-12 sm:col-span-5">
                            <div className="font-medium text-sm">{k.name}</div>
                            <div className="text-[11px] text-muted-foreground">{k.metric}</div>
                          </div>
                          <div className="col-span-6 sm:col-span-2 font-mono text-xs tabular-nums text-muted-foreground">
                            target <span className="text-foreground">{k.target}{k.unit}</span>
                          </div>
                          <div className="col-span-6 sm:col-span-2 font-mono text-xs tabular-nums text-muted-foreground">
                            actual <span className="text-foreground">{k.actual}{k.unit}</span>
                          </div>
                          <div className="col-span-12 sm:col-span-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">w {k.weight}%</span>
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${toneClass(st2.tone)}`}>
                                {pct(att)}
                              </span>
                            </div>
                            <ProgressBar value={att} tone={st2.tone} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* AI insights */}
      <div className="rounded-2xl border border-ai/30 bg-gradient-to-br from-ai/5 via-card to-card p-6 shadow-card">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-ai" />
          <h3 className="font-display text-lg font-semibold">AI scorecard insights</h3>
        </div>
        <ul className="mt-3 grid gap-3 md:grid-cols-3 text-sm">
          <li className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-center gap-1.5 text-xs text-success-foreground">
              <TrendingUp className="h-3.5 w-3.5" /> Momentum
            </div>
            <p className="mt-1">Win rate is 11% above plan — consider raising Q4 quota for West region.</p>
          </li>
          <li className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-center gap-1.5 text-xs text-warning-foreground">
              <AlertTriangle className="h-3.5 w-3.5" /> Watch
            </div>
            <p className="mt-1">Logo churn drifting; recommend NRR play for at-risk accounts in CS portfolio.</p>
          </li>
          <li className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Target className="h-3.5 w-3.5" /> Coaching
            </div>
            <p className="mt-1">First-pass yield is flat 4 weeks. Trigger micro-learning on QC checks for shift B.</p>
          </li>
        </ul>
      </div>
    </div>
  );
}

function ProgressBar({ value, tone }: { value: number; tone: "success" | "warning" | "destructive" | "ai" }) {
  const w = Math.min(100, Math.round(value * 100));
  const bg =
    tone === "success" ? "bg-success" :
    tone === "warning" ? "bg-warning" :
    tone === "destructive" ? "bg-destructive" :
    "bg-gradient-ai";
  return (
    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
      <div className={`h-full ${bg}`} style={{ width: `${w}%` }} />
    </div>
  );
}

function toneClass(tone: "success" | "warning" | "destructive" | "ai") {
  switch (tone) {
    case "success": return "bg-success/15 text-success-foreground";
    case "warning": return "bg-warning/20 text-warning-foreground";
    case "destructive": return "bg-destructive/15 text-destructive";
    case "ai": return "bg-ai/15 text-ai";
  }
}
