import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { TrendingUp, Award, Sparkles, Target } from "lucide-react";
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from "recharts";

export const Route = createFileRoute("/performance")({
  head: () => ({ meta: [{ title: "Performance · OnCloud HCM" }, { name: "description", content: "Always-on, AI-driven appraisals." }] }),
  component: Perf,
});

const radar = [
  { k: "Delivery", v: 92 },
  { k: "Quality", v: 87 },
  { k: "Collaboration", v: 78 },
  { k: "Skill growth", v: 81 },
  { k: "Leadership", v: 70 },
  { k: "Initiative", v: 88 },
];

const top = [
  { n: "Aarav Mehta", role: "Lead Engineer", score: 94, badge: "Quiet performer", tag: "ai" },
  { n: "Diya Kapoor", role: "Sales Manager", score: 91, badge: "Accelerator tier", tag: "success" },
  { n: "Rohan Bose", role: "Production Supervisor", score: 88, badge: "Quality champion", tag: "warning" },
  { n: "Meera Shah", role: "Designer", score: 87, badge: "Mentor", tag: "ai" },
];

function Perf() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Always-on appraisals"
        title="Performance & Incentives"
        description="Objective scoring blends task delivery, quality, peer feedback and skill evolution."
        actions={
          <button onClick={() => toast.success("Q4 performance cycle initiated — calibration meetings drafted")} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow">
            <Sparkles className="h-4 w-4" /> Run cycle
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Avg score (Q3)" value="82.4" delta={4.1} icon={<TrendingUp className="h-5 w-5" />} accent="ai" />
        <StatCard label="Goals on-track" value="71%" delta={2.8} icon={<Target className="h-5 w-5" />} accent="success" />
        <StatCard label="Awards earned" value="38" icon={<Award className="h-5 w-5" />} footer="This quarter" />
        <StatCard label="Variable pay forecast" value="₹12.4L" delta={6.2} accent="warning" />
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-2">
          <h3 className="font-display text-lg font-semibold">Aarav Mehta · Q3 review</h3>
          <p className="text-sm text-muted-foreground">AI-aggregated score across 6 KPIs</p>
          <div className="mt-2 h-64">
            <ResponsiveContainer>
              <RadarChart data={radar}>
                <PolarGrid stroke="oklch(0.92 0.01 250)" />
                <PolarAngleAxis dataKey="k" tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                <PolarRadiusAxis tick={false} axisLine={false} />
                <Radar dataKey="v" stroke="oklch(0.62 0.22 295)" fill="oklch(0.62 0.22 295)" fillOpacity={0.3} strokeWidth={2} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold">Top performers · Q3</h3>
            <button onClick={() => toast("Full leaderboard view — coming soon")} className="text-xs font-medium text-ai hover:underline">View leaderboard →</button>
          </div>
          <ul className="mt-4 space-y-3">
            {top.map((t, i) => (
              <li key={t.n} className="flex items-center gap-4 rounded-xl border border-border p-3 transition hover:border-ai/40 hover:shadow-glow">
                <div className="grid h-8 w-8 place-items-center rounded-md bg-secondary font-display text-sm font-semibold tabular-nums">{i + 1}</div>
                <div className="h-9 w-9 rounded-full bg-gradient-ai" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{t.n}</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                      t.tag === "ai" ? "bg-ai/15 text-ai" :
                      t.tag === "success" ? "bg-success/15 text-success-foreground" :
                      "bg-warning/20 text-warning-foreground"
                    }`}>{t.badge}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">{t.role}</div>
                </div>
                <div className="text-right">
                  <div className="font-display text-2xl font-semibold tabular-nums text-gradient-ai">{t.score}</div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">score</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <h3 className="font-display text-lg font-semibold">Variable pay simulator</h3>
        <p className="text-sm text-muted-foreground">"What-if" your team hits 110% of Q4 targets.</p>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {[
            { l: "Milestone bonuses", v: "₹4,80,000", d: "On verified delivery" },
            { l: "Accelerator payout", v: "₹3,20,000", d: ">110% attainment" },
            { l: "Clawbacks projected", v: "−₹42,000", d: "2 incidents flagged" },
          ].map((x) => (
            <div key={x.l} className="rounded-xl bg-secondary/40 p-4">
              <div className="text-xs text-muted-foreground">{x.l}</div>
              <div className="mt-1 font-display text-2xl font-semibold tabular-nums">{x.v}</div>
              <div className="mt-1 text-xs text-muted-foreground">{x.d}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
