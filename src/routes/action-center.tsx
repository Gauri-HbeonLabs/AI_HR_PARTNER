import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { AlertTriangle, Brain, CheckCircle2, Sparkles, Zap, ArrowRight, RotateCcw, ShieldCheck, Info, X, ChevronRight, Target } from "lucide-react";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { aiCeoStore, useAiCeo, type Signal, type SignalTone } from "@/lib/aiCeoStore";

export const Route = createFileRoute("/action-center")({
  head: () => ({
    meta: [
      { title: "AI CEO Action Center · OnCloud HCM" },
      { name: "description", content: "Review autonomous signals, inspect reasoning, and apply suggestions that reshape the dashboard." },
    ],
  }),
  component: ActionCenter,
});

const TONE: Record<SignalTone, { wrap: string; chip: string; icon: any }> = {
  warning: { wrap: "border-warning/40", chip: "bg-warning/15 text-warning-foreground border-warning/30", icon: AlertTriangle },
  success: { wrap: "border-success/40", chip: "bg-success/15 text-success-foreground border-success/30", icon: CheckCircle2 },
  ai: { wrap: "border-ai/40", chip: "bg-ai/10 text-ai border-ai/30", icon: Brain },
  info: { wrap: "border-border", chip: "bg-secondary text-muted-foreground border-border", icon: Info },
};

function ActionCenter() {
  const signals = useAiCeo((s) => s.signals);
  const activity = useAiCeo((s) => s.activity);
  const selectedFromStore = useAiCeo((s) => s.selectedSignalId);
  const [filter, setFilter] = useState<"all" | "pending" | "applied" | "dismissed">("pending");
  const [selectedId, setSelectedId] = useState<string>(selectedFromStore ?? signals[0]?.id ?? "");

  const filtered = signals.filter((s) => (filter === "all" ? true : s.status === filter));
  const selected = signals.find((s) => s.id === selectedId) ?? filtered[0];

  // Mirror local selection into the global store so the dashboard can highlight.
  useEffect(() => {
    aiCeoStore.selectSignal(selected?.id ?? null);
  }, [selected?.id]);

  const counts = {
    pending: signals.filter((s) => s.status === "pending").length,
    applied: signals.filter((s) => s.status === "applied").length,
    dismissed: signals.filter((s) => s.status === "dismissed").length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AI CEO · Action center"
        title="Review · Reason · Act"
        description="Each signal is a perception → reasoning bundle. Applying a suggestion mutates the live dashboard."
        actions={
          <>
            <button onClick={() => aiCeoStore.reset()} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary">
              <RotateCcw className="h-4 w-4" /> Reset session
            </button>
            <Link to="/" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow">
              <Sparkles className="h-4 w-4" /> Open dashboard <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="Pending" value={counts.pending} tone="ai" />
        <Tile label="Applied" value={counts.applied} tone="success" />
        <Tile label="Dismissed" value={counts.dismissed} tone="muted" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["pending", "applied", "dismissed", "all"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`h-8 rounded-full px-3 text-xs font-medium capitalize ${filter === f ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
          >
            {f} {f !== "all" && <span className="ml-1 opacity-70">{counts[f as keyof typeof counts]}</span>}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        {/* List */}
        <div className="space-y-3">
          {filtered.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Nothing here. Switch filter to see other signals.
            </div>
          )}
          {filtered.map((sig) => {
            const t = TONE[sig.tone];
            const Icon = t.icon;
            const active = selected?.id === sig.id;
            return (
              <button
                key={sig.id}
                onClick={() => setSelectedId(sig.id)}
                className={`group flex w-full items-start gap-3 rounded-2xl border bg-card p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-glow ${active ? "border-ai/60 ring-1 ring-ai/30" : t.wrap}`}
              >
                <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${t.chip}`}><Icon className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-medium">{sig.title}</h3>
                    <StatusBadge status={sig.status} />
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{sig.body}</p>
                  <div className="mt-2 flex items-center gap-3 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <span>{sig.source}</span>
                    <span>·</span>
                    <span className="text-ai">Confidence {sig.confidence}%</span>
                  </div>
                </div>
                <ChevronRight className="mt-2 h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
              </button>
            );
          })}
        </div>

        {/* Detail */}
        {selected && (
          <motion.div
            key={selected.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${TONE[selected.tone].chip}`}>
                  {(() => { const I = TONE[selected.tone].icon; return <I className="h-3 w-3" />; })()}
                  {selected.tone.toUpperCase()}
                </div>
                <h2 className="mt-2 font-display text-xl font-semibold">{selected.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{selected.body}</p>
              </div>
              <StatusBadge status={selected.status} large />
            </div>

            <Section title="Reasoning trace" icon={Brain}>
              <ol className="space-y-1.5 text-sm">
                {selected.reasoning.map((r, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono text-xs text-ai">{(i + 1).toString().padStart(2, "0")}</span>
                    <span className="text-muted-foreground">{r}</span>
                  </li>
                ))}
              </ol>
            </Section>

            <Section title="Suggested action" icon={Sparkles}>
              <div className="rounded-lg border border-ai/30 bg-ai/5 p-3 text-sm">{selected.suggestion}</div>
            </Section>

            <Section title="Projected impact" icon={ShieldCheck}>
              <ul className="space-y-1.5 text-sm">
                {selected.impact.map((i, k) => (
                  <li key={k} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                    <span className="text-muted-foreground">{i}</span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Dashboard widgets affected" icon={Target}>
              <div className="flex flex-wrap gap-1.5">
                {selected.targetLabels.map((label) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1 rounded-full border border-ai/30 bg-ai/10 px-2.5 py-1 text-[11px] font-medium text-ai"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-ai animate-pulse" />
                    {label}
                  </span>
                ))}
              </div>
              <Link
                to="/"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-ai hover:underline"
              >
                Preview highlights on dashboard <ArrowRight className="h-3 w-3" />
              </Link>
            </Section>

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              {selected.status === "pending" ? (
                <>
                  <button
                    onClick={() => aiCeoStore.apply(selected.id)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-4 text-sm font-medium text-white shadow-glow"
                  >
                    <Sparkles className="h-4 w-4" /> Apply suggestion
                  </button>
                  <button
                    onClick={() => aiCeoStore.dismiss(selected.id)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"
                  >
                    <X className="h-4 w-4" /> Dismiss
                  </button>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {selected.status === "applied" ? "Already applied — dashboard widgets updated." : "Dismissed — won't re-surface this session."}
                </span>
              )}
              <span className="ml-auto text-xs text-muted-foreground">Confidence <span className="font-mono text-ai">{selected.confidence}%</span></span>
            </div>
          </motion.div>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <h3 className="font-display text-lg font-semibold">Live action log</h3>
        <p className="text-sm text-muted-foreground">Every applied suggestion appends to the agent activity feed shown on the dashboard.</p>
        <ul className="mt-4 space-y-2">
          {activity.slice(0, 8).map((x) => (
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
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: any; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" /> {title}
      </div>
      {children}
    </div>
  );
}

function StatusBadge({ status, large }: { status: Signal["status"]; large?: boolean }) {
  const map = {
    pending: "bg-ai/10 text-ai border-ai/30",
    applied: "bg-success/15 text-success-foreground border-success/30",
    dismissed: "bg-muted text-muted-foreground border-border",
  } as const;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${large ? "text-xs" : "text-[10px]"} font-medium ${map[status]}`}>
      {status === "applied" && <CheckCircle2 className="h-3 w-3" />}
      {status.toUpperCase()}
    </span>
  );
}

function Tile({ label, value, tone }: { label: string; value: number; tone: "ai" | "success" | "muted" }) {
  const t = tone === "ai" ? "text-ai" : tone === "success" ? "text-success" : "text-muted-foreground";
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 font-display text-3xl font-semibold ${t}`}>{value}</div>
    </div>
  );
}
