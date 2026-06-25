import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tabs, TabsList, TabsTrigger, TabsContent,
} from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Clock, Bot, User, Play, Settings2, CheckCircle2, XCircle, Sparkles, Edit3, Trash2,
  Globe, RefreshCw, AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useCurrentActor } from "@/lib/currentActor";
import {
  COMMON_TIMEZONES,
  deleteDraft,
  generateNow,
  getSettings,
  listAutoDsrs,
  localDateInTz,
  localHourInTz,
  reviewDraft,
  runTick,
  submitDraft,
  teammatesList,
  updateDraft,
  updateGlobal,
  updateSettings,
  useAutoDsrs,
  useAutoGlobal,
  type AutoDsr,
  type AutoDsrStatus,
  type AutoDsrTask,
} from "@/lib/autoDsr";

export const Route = createFileRoute("/auto-dsr")({
  head: () => ({
    meta: [
      { title: "Auto DSR · OnCloud HCM" },
      { name: "description", content: "Timezone-aware automatic Daily Status Reports for every teammate with draft / approval states." },
    ],
  }),
  component: AutoDsrPage,
});

const statusMeta: Record<AutoDsrStatus, { label: string; cls: string }> = {
  draft:     { label: "Draft",     cls: "bg-secondary text-foreground border-border" },
  submitted: { label: "Submitted", cls: "bg-warning/15 text-warning-foreground border-warning/30" },
  approved:  { label: "Approved",  cls: "bg-success/15 text-success-foreground border-success/30" },
  rejected:  { label: "Rejected",  cls: "bg-destructive/15 text-destructive border-destructive/30" },
};

function AutoDsrPage() {
  const global = useAutoGlobal();
  const drafts = useAutoDsrs();
  const actor = useCurrentActor();
  const teammates = useMemo(() => teammatesList(), []);
  const [editing, setEditing] = useState<AutoDsr | null>(null);
  const [reviewing, setReviewing] = useState<AutoDsr | null>(null);

  const counts = useMemo(() => {
    const c: Record<AutoDsrStatus, number> = { draft: 0, submitted: 0, approved: 0, rejected: 0 };
    for (const d of drafts) c[d.status]++;
    return c;
  }, [drafts]);

  function handleRunNow() {
    const r = runTick(new Date());
    toast.success(`Scheduler tick: ${r.generated} generated, ${r.skipped} skipped`);
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Operations · automation"
        title="Automatic DSR"
        description="Every teammate's day is closed with an auto-generated Daily Status Report at their local cutoff. Edit drafts, submit for review, and approve."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleRunNow}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Run scheduler now
            </Button>
          </div>
        }
      />

      {/* Global settings card */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="mb-4 flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-ai" />
          <h2 className="font-display text-base font-semibold">Global defaults</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Scheduler</span>
            <select
              value={global.enabled ? "on" : "off"}
              onChange={(e) => updateGlobal({ enabled: e.target.value === "on" })}
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai/60"
            >
              <option value="on">Enabled</option>
              <option value="off">Paused</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Default timezone</span>
            <select
              value={global.defaultTimezone}
              onChange={(e) => updateGlobal({ defaultTimezone: e.target.value })}
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai/60"
            >
              {COMMON_TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Default cutoff hour</span>
            <input
              type="number" min={0} max={23}
              value={global.defaultCutoffHour}
              onChange={(e) => updateGlobal({ defaultCutoffHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)) })}
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai/60"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">AI auto-approve</span>
            <select
              value={global.defaultAgentAutoApprove ? "on" : "off"}
              onChange={(e) => updateGlobal({ defaultAgentAutoApprove: e.target.value === "on" })}
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai/60"
            >
              <option value="off">Require review</option>
              <option value="on">Auto-approve agents</option>
            </select>
          </label>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Sparkles className="h-3 w-3 text-ai" />
          Last tick: {global.lastTickAt ? new Date(global.lastTickAt).toLocaleTimeString() : "—"} ·
          Drafts {counts.draft} · Submitted {counts.submitted} · Approved {counts.approved} · Rejected {counts.rejected}
        </p>
      </section>

      <Tabs defaultValue="reports">
        <TabsList>
          <TabsTrigger value="reports">Reports ({drafts.length})</TabsTrigger>
          <TabsTrigger value="teammates">Teammates ({teammates.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="reports" className="mt-5">
          {drafts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/40 px-6 py-12 text-center">
              <Clock className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">No auto-DSRs yet</p>
              <p className="text-xs text-muted-foreground">They'll appear once a teammate's local clock crosses their cutoff hour.</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={handleRunNow}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Run scheduler now
              </Button>
            </div>
          ) : (
            <div className="grid gap-3">
              {drafts.map((d) => (
                <ReportCard
                  key={d.id}
                  dsr={d}
                  onEdit={() => setEditing(d)}
                  onSubmit={() => { try { submitDraft(d.id); toast.success("Submitted for review"); } catch (e) { toast.error((e as Error).message); } }}
                  onReview={() => setReviewing(d)}
                  onDelete={() => { deleteDraft(d.id); toast.success("Draft deleted"); }}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="teammates" className="mt-5">
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
            <table className="w-full text-sm">
              <thead className="bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left">Teammate</th>
                  <th className="px-4 py-2 text-left">Timezone</th>
                  <th className="px-4 py-2 text-left">Cutoff</th>
                  <th className="px-4 py-2 text-left">Local now</th>
                  <th className="px-4 py-2 text-left">Auto</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {teammates.map((t) => {
                  const s = getSettings(t.kind, t.id);
                  const now = new Date();
                  const localDate = localDateInTz(now, s.timezone);
                  const localHour = localHourInTz(now, s.timezone);
                  return (
                    <tr key={`${t.kind}:${t.id}`} className="hover:bg-secondary/20">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className={`grid h-7 w-7 place-items-center rounded-full ${t.kind === "agent" ? "bg-gradient-ai text-white" : "bg-secondary"}`}>
                            {t.kind === "agent" ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                          </span>
                          <div className="leading-tight">
                            <div className="font-medium">{t.name}</div>
                            <div className="text-[11px] text-muted-foreground">{t.role}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          value={s.timezone}
                          onChange={(e) => updateSettings(t.kind, t.id, { timezone: e.target.value })}
                          className="h-8 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-ai/60"
                        >
                          {COMMON_TIMEZONES.includes(s.timezone) ? null : <option value={s.timezone}>{s.timezone}</option>}
                          {COMMON_TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number" min={0} max={23} value={s.cutoffHour}
                          onChange={(e) => updateSettings(t.kind, t.id, { cutoffHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)) })}
                          className="h-8 w-16 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-ai/60"
                        />
                        <span className="ml-1 text-[11px] text-muted-foreground">:00</span>
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        <span className="font-mono tabular-nums">{localDate} · {String(localHour).padStart(2, "0")}:00</span>
                        {localHour >= s.cutoffHour && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-success/15 px-1.5 py-0.5 text-[10px] text-success-foreground">past cutoff</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        <label className="inline-flex items-center gap-1.5 text-xs">
                          <input
                            type="checkbox" checked={s.enabled}
                            onChange={(e) => updateSettings(t.kind, t.id, { enabled: e.target.checked })}
                          />
                          enabled
                        </label>
                        {t.kind === "agent" && (
                          <label className="ml-3 inline-flex items-center gap-1.5 text-xs">
                            <input
                              type="checkbox" checked={!!s.autoApprove}
                              onChange={(e) => updateSettings(t.kind, t.id, { autoApprove: e.target.checked })}
                            />
                            auto-approve
                          </label>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          size="sm" variant="outline"
                          onClick={() => {
                            const r = generateNow(t.kind, t.id);
                            if (r) toast.success(`Generated draft for ${t.name}`);
                          }}
                        >
                          <Play className="mr-1 h-3 w-3" /> Generate now
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      <EditDraftDialog
        dsr={editing}
        onClose={() => setEditing(null)}
        onSave={(patch) => {
          if (!editing) return;
          try { updateDraft(editing.id, patch); toast.success("Draft saved"); setEditing(null); }
          catch (e) { toast.error((e as Error).message); }
        }}
      />

      <ReviewDialog
        dsr={reviewing}
        actor={actor.name}
        onClose={() => setReviewing(null)}
        onDecide={(decision, note) => {
          if (!reviewing) return;
          try { reviewDraft(reviewing.id, decision, actor.name, note); toast.success(`Marked ${decision}`); setReviewing(null); }
          catch (e) { toast.error((e as Error).message); }
        }}
      />
    </div>
  );
}

function ReportCard({ dsr, onEdit, onSubmit, onReview, onDelete }: {
  dsr: AutoDsr;
  onEdit: () => void; onSubmit: () => void; onReview: () => void; onDelete: () => void;
}) {
  const m = statusMeta[dsr.status];
  return (
    <article className="rounded-xl border border-border bg-card p-4 shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`grid h-8 w-8 place-items-center rounded-full ${dsr.kind === "agent" ? "bg-gradient-ai text-white" : "bg-secondary"}`}>
            {dsr.kind === "agent" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
          </span>
          <div className="leading-tight">
            <div className="font-medium">{dsr.teammateName} <span className="text-xs font-normal text-muted-foreground">· {dsr.teammateRole}</span></div>
            <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
              <Globe className="h-3 w-3" /> {dsr.localDate} · {dsr.timezone} · {dsr.totalHours}h · {dsr.tasks.length} task{dsr.tasks.length === 1 ? "" : "s"}
              <span className="text-muted-foreground/60">· {dsr.source}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={m.cls}>{m.label}</Badge>
        </div>
      </header>

      {dsr.tasks.length > 0 ? (
        <ul className="mt-3 space-y-1 text-sm">
          {dsr.tasks.map((t, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 border-b border-border/40 py-1 last:border-0">
              <span className="truncate">{t.title}</span>
              <span className="font-mono tabular-nums text-xs text-muted-foreground">{t.hours}h</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 rounded-md border border-dashed border-border bg-secondary/20 p-2.5 text-xs text-muted-foreground">
          <AlertCircle className="h-3.5 w-3.5" /> No activity captured for this day.
        </p>
      )}

      {(dsr.blockers || dsr.tomorrow) && (
        <div className="mt-3 grid gap-2 text-xs md:grid-cols-2">
          {dsr.blockers && <div className="rounded-md border border-warning/30 bg-warning/10 p-2"><span className="font-semibold">Blockers: </span>{dsr.blockers}</div>}
          {dsr.tomorrow && <div className="rounded-md border border-border bg-background/40 p-2"><span className="font-semibold">Tomorrow: </span>{dsr.tomorrow}</div>}
        </div>
      )}

      {dsr.reviewedBy && (
        <p className="mt-3 text-[11px] text-muted-foreground">
          {dsr.status === "approved" ? "✅ Approved" : dsr.status === "rejected" ? "↩️ Rejected" : ""} by {dsr.reviewedBy} · {dsr.reviewedAt ? new Date(dsr.reviewedAt).toLocaleString() : ""}
          {dsr.reviewNote && <> — “{dsr.reviewNote}”</>}
        </p>
      )}

      <footer className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        {(dsr.status === "draft" || dsr.status === "rejected") && (
          <>
            <Button size="sm" variant="outline" onClick={onEdit}><Edit3 className="mr-1 h-3 w-3" /> Edit</Button>
            <Button size="sm" variant="outline" onClick={onDelete}><Trash2 className="mr-1 h-3 w-3" /> Delete</Button>
            <Button size="sm" onClick={onSubmit}><CheckCircle2 className="mr-1 h-3 w-3" /> Submit</Button>
          </>
        )}
        {dsr.status === "submitted" && (
          <Button size="sm" onClick={onReview}><CheckCircle2 className="mr-1 h-3 w-3" /> Review</Button>
        )}
      </footer>
    </article>
  );
}

function EditDraftDialog({ dsr, onClose, onSave }: {
  dsr: AutoDsr | null;
  onClose: () => void;
  onSave: (patch: { tasks: AutoDsrTask[]; blockers?: string; tomorrow?: string }) => void;
}) {
  const [tasks, setTasks] = useState<AutoDsrTask[]>([]);
  const [blockers, setBlockers] = useState("");
  const [tomorrow, setTomorrow] = useState("");
  useEffect(() => {
    if (dsr) {
      setTasks(dsr.tasks.length ? dsr.tasks : [{ title: "", hours: 0, source: "manual" }]);
      setBlockers(dsr.blockers ?? "");
      setTomorrow(dsr.tomorrow ?? "");
    }
  }, [dsr?.id]);

  return (
    <Dialog open={!!dsr} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit draft DSR</DialogTitle>
          <DialogDescription>
            {dsr && <>For <strong>{dsr.teammateName}</strong> · {dsr.localDate} ({dsr.timezone})</>}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            {tasks.map((t, i) => (
              <div key={i} className="grid grid-cols-[1fr_80px_auto] items-center gap-2">
                <input
                  value={t.title}
                  onChange={(e) => setTasks((rows) => rows.map((r, idx) => idx === i ? { ...r, title: e.target.value } : r))}
                  placeholder="Task description"
                  className="h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-ai/60"
                />
                <input
                  type="number" step="0.25" min={0} value={t.hours}
                  onChange={(e) => setTasks((rows) => rows.map((r, idx) => idx === i ? { ...r, hours: Number(e.target.value) || 0 } : r))}
                  className="h-9 rounded-md border border-border bg-background px-2 text-right font-mono text-sm outline-none focus:border-ai/60"
                />
                <button
                  type="button"
                  onClick={() => setTasks((rows) => rows.length > 1 ? rows.filter((_, idx) => idx !== i) : rows)}
                  className="grid h-9 w-9 place-items-center rounded-md border border-border text-muted-foreground hover:border-destructive/50 hover:text-destructive"
                ><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <Button type="button" size="sm" variant="outline" onClick={() => setTasks((r) => [...r, { title: "", hours: 0, source: "manual" }])}>+ Add task</Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Blockers</span>
              <textarea value={blockers} onChange={(e) => setBlockers(e.target.value)} rows={3}
                className="w-full rounded-md border border-border bg-background p-2 text-sm outline-none focus:border-ai/60" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tomorrow</span>
              <textarea value={tomorrow} onChange={(e) => setTomorrow(e.target.value)} rows={3}
                className="w-full rounded-md border border-border bg-background p-2 text-sm outline-none focus:border-ai/60" />
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave({
            tasks: tasks.filter((t) => t.title.trim().length > 0).map((t) => ({ ...t, title: t.title.trim() })),
            blockers: blockers.trim() || undefined,
            tomorrow: tomorrow.trim() || undefined,
          })}>Save draft</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReviewDialog({ dsr, actor, onClose, onDecide }: {
  dsr: AutoDsr | null; actor: string;
  onClose: () => void; onDecide: (d: "approved" | "rejected", note?: string) => void;
}) {
  const [note, setNote] = useState("");
  useEffect(() => { setNote(""); }, [dsr?.id]);
  return (
    <Dialog open={!!dsr} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Review submitted DSR</DialogTitle>
          <DialogDescription>
            {dsr && <>From <strong>{dsr.teammateName}</strong> · {dsr.localDate} · {dsr.totalHours}h · reviewing as {actor}</>}
          </DialogDescription>
        </DialogHeader>
        {dsr && (
          <ul className="max-h-60 space-y-1 overflow-auto rounded-md border border-border bg-background/40 p-2 text-sm">
            {dsr.tasks.map((t, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 border-b border-border/40 py-1 last:border-0">
                <span>{t.title}</span>
                <span className="font-mono text-xs text-muted-foreground">{t.hours}h</span>
              </li>
            ))}
            {dsr.tasks.length === 0 && <li className="text-xs text-muted-foreground">No tasks listed.</li>}
          </ul>
        )}
        <textarea
          value={note} onChange={(e) => setNote(e.target.value)} rows={2}
          placeholder="Reviewer note (optional)"
          className="w-full rounded-md border border-border bg-background p-2 text-sm outline-none focus:border-ai/60"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onDecide("rejected", note)}>
            <XCircle className="mr-1 h-3.5 w-3.5" /> Reject
          </Button>
          <Button onClick={() => onDecide("approved", note)}>
            <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Keep the import-only references alive to satisfy TS unused warnings.
void listAutoDsrs;
