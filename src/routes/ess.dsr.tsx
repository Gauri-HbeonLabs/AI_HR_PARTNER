import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ArrowLeft, CheckCircle2, ClipboardList, Loader2, Plus, Sparkles, Trash2,
  AlertCircle, History, Clock,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ApiError, clearToken, essApi, isAuthenticated,
  type DsrEntry, type DsrTask,
} from "@/lib/essApi";

export const Route = createFileRoute("/ess/dsr")({
  head: () => ({
    meta: [
      { title: "Daily Status Report · OnCloud HCM" },
      { name: "description", content: "Log your day's tasks, hours and blockers — required before punch-out so attendance is counted." },
    ],
  }),
  component: DsrPage,
});

type Draft = { title: string; hours: string };

function DsrPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated()) navigate({ to: "/login", search: { redirect: "/ess/dsr" } });
  }, [navigate]);

  const todayQ = useQuery({
    queryKey: ["ess", "dsr", "today"],
    queryFn: essApi.dsrToday,
    enabled: isAuthenticated(),
    retry: false,
  });
  const historyQ = useQuery({
    queryKey: ["ess", "dsr", "history"],
    queryFn: () => essApi.dsrHistory(14),
    enabled: isAuthenticated(),
  });

  useEffect(() => {
    if (todayQ.error instanceof ApiError && todayQ.error.status === 401) {
      clearToken();
      navigate({ to: "/login", search: { redirect: "/ess/dsr" } });
    }
  }, [todayQ.error, navigate]);

  const existing = todayQ.data ?? null;

  const [tasks, setTasks] = useState<Draft[]>([{ title: "", hours: "" }]);
  const [blockers, setBlockers] = useState("");
  const [tomorrow, setTomorrow] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Seed editor from existing record once it loads
  useEffect(() => {
    if (existing) {
      setTasks(existing.tasks.map((t) => ({ title: t.title, hours: String(t.hours) })));
      setBlockers(existing.blockers ?? "");
      setTomorrow(existing.tomorrow ?? "");
    }
  }, [existing]);

  const submitMut = useMutation({
    mutationFn: () => {
      const cleaned: DsrTask[] = tasks
        .map((t) => ({ title: t.title.trim(), hours: parseFloat(t.hours) || 0 }))
        .filter((t) => t.title.length > 0);
      return essApi.submitDsr({ tasks: cleaned, blockers, tomorrow });
    },
    onMutate: () => setFormError(null),
    onSuccess: (entry) => {
      qc.setQueryData(["ess", "dsr", "today"], entry);
      qc.invalidateQueries({ queryKey: ["ess", "dsr", "history"] });
      qc.invalidateQueries({ queryKey: ["ess", "punch-status"] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Could not submit DSR");
    },
  });

  const totalHours = tasks.reduce((s, t) => s + (parseFloat(t.hours) || 0), 0);

  function updateTask(i: number, patch: Partial<Draft>) {
    setTasks((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addTask() {
    setTasks((rows) => [...rows, { title: "", hours: "" }]);
  }
  function removeTask(i: number) {
    setTasks((rows) => rows.length > 1 ? rows.filter((_, idx) => idx !== i) : rows);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Self service · daily status"
        title="Daily Status Report"
        description="Log what you worked on today. Your attendance is counted only once this is filed — punch-out is locked until then."
        actions={
          <Link
            to="/ess"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:border-ai/50 hover:text-ai"
          >
            <ArrowLeft className="h-4 w-4" /> Back to ESS
          </Link>
        }
      />

      {existing && (
        <div className="flex items-start gap-2 rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm">
          <CheckCircle2 className="mt-0.5 h-4 w-4 text-success-foreground" />
          <div className="flex-1">
            <div className="font-medium text-success-foreground">DSR filed for {existing.date}</div>
            <div className="text-xs text-muted-foreground">
              {existing.totalHours}h logged across {existing.tasks.length} task{existing.tasks.length === 1 ? "" : "s"} ·
              {" "}submitted {new Date(existing.submittedAt).toLocaleTimeString()}. Edits below will overwrite today's entry.
            </div>
          </div>
        </div>
      )}

      <section className="rounded-2xl border border-border bg-card shadow-card">
        <header className="flex items-center justify-between border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-ai" />
            <h2 className="font-display text-base font-semibold">Today's tasks</h2>
          </div>
          <div className="text-xs text-muted-foreground">
            Total: <span className="font-mono tabular-nums font-medium text-foreground">{totalHours.toFixed(2)}h</span>
          </div>
        </header>

        {todayQ.isLoading ? (
          <div className="space-y-2 p-5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <form
            className="space-y-4 p-5"
            onSubmit={(e) => { e.preventDefault(); submitMut.mutate(); }}
          >
            <ul className="space-y-2">
              {tasks.map((t, i) => (
                <li key={i} className="grid grid-cols-[1fr_96px_auto] items-center gap-2">
                  <input
                    value={t.title}
                    onChange={(e) => updateTask(i, { title: e.target.value })}
                    placeholder={`Task ${i + 1} — what did you work on?`}
                    className="h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-ai/60"
                  />
                  <input
                    value={t.hours}
                    onChange={(e) => updateTask(i, { hours: e.target.value })}
                    inputMode="decimal"
                    placeholder="Hours"
                    className="h-9 rounded-md border border-border bg-background px-3 text-right font-mono text-sm tabular-nums outline-none focus:border-ai/60"
                  />
                  <button
                    type="button"
                    onClick={() => removeTask(i)}
                    disabled={tasks.length === 1}
                    className="grid h-9 w-9 place-items-center rounded-md border border-border text-muted-foreground hover:border-destructive/50 hover:text-destructive disabled:opacity-40"
                    aria-label="Remove task"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={addTask}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-dashed border-border px-3 text-xs font-medium text-muted-foreground hover:border-ai/50 hover:text-ai"
            >
              <Plus className="h-3.5 w-3.5" /> Add task
            </button>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Blockers</span>
                <textarea
                  value={blockers}
                  onChange={(e) => setBlockers(e.target.value)}
                  rows={3}
                  placeholder="Anything that slowed you down today?"
                  className="mt-1.5 w-full rounded-md border border-border bg-background p-3 text-sm outline-none focus:border-ai/60"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Plan for tomorrow</span>
                <textarea
                  value={tomorrow}
                  onChange={(e) => setTomorrow(e.target.value)}
                  rows={3}
                  placeholder="What will you tackle first tomorrow?"
                  className="mt-1.5 w-full rounded-md border border-border bg-background p-3 text-sm outline-none focus:border-ai/60"
                />
              </label>
            </div>

            {formError && (
              <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 text-destructive" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Sparkles className="h-3 w-3 text-ai" />
                Once submitted, you can punch out and today will be marked Present.
              </p>
              <button
                type="submit"
                disabled={submitMut.isPending}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-4 text-sm font-medium text-white shadow-glow disabled:opacity-60"
              >
                {submitMut.isPending
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</>
                  : <><CheckCircle2 className="h-4 w-4" /> {existing ? "Update DSR" : "Submit DSR"}</>}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-card">
        <header className="flex items-center gap-2 border-b border-border px-5 py-3">
          <History className="h-4 w-4 text-ai" />
          <h2 className="font-display text-base font-semibold">Recent DSRs</h2>
        </header>
        {historyQ.isLoading ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : (historyQ.data?.length ?? 0) === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-muted-foreground">
            No DSRs yet. Submit today's report above to get started.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {historyQ.data!.map((d) => <HistoryRow key={d.id} dsr={d} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

function HistoryRow({ dsr }: { dsr: DsrEntry }) {
  const [open, setOpen] = useState(false);
  const dateLabel = new Date(dsr.date + "T00:00:00").toLocaleDateString(undefined, {
    weekday: "short", month: "short", day: "numeric",
  });
  return (
    <li className="px-5 py-3 text-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 text-left"
      >
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-success/15 text-success-foreground">
          <CheckCircle2 className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-medium">{dateLabel}</div>
          <div className="text-xs text-muted-foreground">
            {dsr.tasks.length} task{dsr.tasks.length === 1 ? "" : "s"} · {dsr.totalHours}h
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          <Clock className="h-3 w-3" /> {new Date(dsr.submittedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-2 rounded-md border border-border bg-background/40 p-3 text-xs">
          <ul className="space-y-1">
            {dsr.tasks.map((t, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3">
                <span>{t.title}</span>
                <span className="font-mono tabular-nums text-muted-foreground">{t.hours}h</span>
              </li>
            ))}
          </ul>
          {dsr.blockers && (
            <p><span className="font-semibold text-foreground">Blockers: </span>{dsr.blockers}</p>
          )}
          {dsr.tomorrow && (
            <p><span className="font-semibold text-foreground">Tomorrow: </span>{dsr.tomorrow}</p>
          )}
        </div>
      )}
    </li>
  );
}
