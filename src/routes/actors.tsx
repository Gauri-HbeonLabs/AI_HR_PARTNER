import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { UserCog, Plus, Pencil, Check, X, Power, PowerOff, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import {
  type Actor,
  addActor,
  deriveInitials,
  setActorDisabled,
  updateActor,
  useActors,
  useCurrentActor,
} from "@/lib/currentActor";

export const Route = createFileRoute("/actors")({
  head: () => ({
    meta: [
      { title: "Actors — OnCloud HCM" },
      { name: "description", content: "Create, edit, and disable actors used by the Acting as selector for audit attribution." },
    ],
  }),
  component: ActorsPage,
});

type Draft = { name: string; role: string; initials: string };

function ActorsPage() {
  const actors = useActors();
  const current = useCurrentActor();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ name: "", role: "", initials: "" });
  const [creating, setCreating] = useState(false);
  const [newDraft, setNewDraft] = useState<Draft>({ name: "", role: "", initials: "" });

  const enabled = actors.filter((a) => !a.disabled).length;
  const disabled = actors.length - enabled;

  const startEdit = (a: Actor) => {
    setEditingId(a.id);
    setDraft({ name: a.name, role: a.role, initials: a.initials });
  };
  const cancelEdit = () => { setEditingId(null); };
  const saveEdit = () => {
    if (!editingId) return;
    if (!draft.name.trim() || !draft.role.trim()) return;
    updateActor(editingId, {
      name: draft.name.trim(),
      role: draft.role.trim(),
      initials: draft.initials.trim() || deriveInitials(draft.name),
    });
    setEditingId(null);
  };

  const startCreate = () => {
    setCreating(true);
    setNewDraft({ name: "", role: "", initials: "" });
  };
  const cancelCreate = () => { setCreating(false); };
  const saveCreate = () => {
    if (!newDraft.name.trim() || !newDraft.role.trim()) return;
    addActor({
      name: newDraft.name.trim(),
      role: newDraft.role.trim(),
      initials: newDraft.initials.trim() || undefined,
    });
    setCreating(false);
  };

  return (
    <div className="space-y-6 p-6">
      <PageHeader
        eyebrow="Admin"
        title="Actors"
        description="Manage the people who appear in the “Acting as” selector. Disabling an actor hides them from the selector but preserves their history in audit logs."
        actions={
          <button
            onClick={startCreate}
            disabled={creating}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> New actor
          </button>
        }
      />

      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Total actors" value={String(actors.length)} />
        <Stat label="Enabled" value={String(enabled)} />
        <Stat label="Disabled" value={String(disabled)} />
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex items-center gap-2 border-b border-border px-5 py-3">
          <UserCog className="h-4 w-4 text-ai" />
          <h2 className="font-display text-base font-semibold">Directory</h2>
          <span className="text-xs text-muted-foreground">· acting as <strong className="text-foreground">{current.name}</strong></span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-5 py-2.5 font-medium">Actor</th>
                <th className="px-5 py-2.5 font-medium">Role</th>
                <th className="px-5 py-2.5 font-medium">Initials</th>
                <th className="px-5 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {creating && (
                <tr className="border-t border-border bg-ai/5">
                  <td className="px-5 py-3">
                    <input
                      autoFocus
                      value={newDraft.name}
                      onChange={(e) => setNewDraft({ ...newDraft, name: e.target.value })}
                      placeholder="Full name"
                      className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai"
                    />
                  </td>
                  <td className="px-5 py-3">
                    <input
                      value={newDraft.role}
                      onChange={(e) => setNewDraft({ ...newDraft, role: e.target.value })}
                      placeholder="Role / title"
                      className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai"
                    />
                  </td>
                  <td className="px-5 py-3">
                    <input
                      value={newDraft.initials}
                      onChange={(e) => setNewDraft({ ...newDraft, initials: e.target.value.toUpperCase() })}
                      placeholder={newDraft.name ? deriveInitials(newDraft.name) : "AB"}
                      maxLength={3}
                      className="h-9 w-16 rounded-md border border-border bg-background px-2 text-sm uppercase outline-none focus:border-ai"
                    />
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">New · enabled</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      <IconBtn onClick={saveCreate} disabled={!newDraft.name.trim() || !newDraft.role.trim()} tone="primary" label="Save">
                        <Check className="h-4 w-4" />
                      </IconBtn>
                      <IconBtn onClick={cancelCreate} label="Cancel">
                        <X className="h-4 w-4" />
                      </IconBtn>
                    </div>
                  </td>
                </tr>
              )}

              {actors.map((a) => {
                const isEditing = editingId === a.id;
                const isCurrent = current.id === a.id;
                return (
                  <tr key={a.id} className={`border-t border-border ${a.disabled ? "opacity-60" : ""}`}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-ai text-[11px] font-semibold text-white">
                          {isEditing ? deriveInitials(draft.name || a.name) : a.initials}
                        </div>
                        <div className="min-w-0">
                          {isEditing ? (
                            <input
                              autoFocus
                              value={draft.name}
                              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                              className="h-8 w-48 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai"
                            />
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-foreground">{a.name}</span>
                              {isCurrent && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-ai/15 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-ai">
                                  <ShieldCheck className="h-2.5 w-2.5" /> You
                                </span>
                              )}
                            </div>
                          )}
                          <div className="text-[11px] text-muted-foreground">{a.id}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      {isEditing ? (
                        <input
                          value={draft.role}
                          onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                          className="h-8 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai"
                        />
                      ) : (
                        <span className="text-muted-foreground">{a.role}</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {isEditing ? (
                        <input
                          value={draft.initials}
                          onChange={(e) => setDraft({ ...draft, initials: e.target.value.toUpperCase() })}
                          maxLength={3}
                          placeholder={deriveInitials(draft.name || a.name)}
                          className="h-8 w-16 rounded-md border border-border bg-background px-2 text-sm uppercase outline-none focus:border-ai"
                        />
                      ) : (
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{a.initials}</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {a.disabled ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning">
                          <PowerOff className="h-3 w-3" /> Disabled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success">
                          <Power className="h-3 w-3" /> Enabled
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1.5">
                        {isEditing ? (
                          <>
                            <IconBtn onClick={saveEdit} disabled={!draft.name.trim() || !draft.role.trim()} tone="primary" label="Save">
                              <Check className="h-4 w-4" />
                            </IconBtn>
                            <IconBtn onClick={cancelEdit} label="Cancel">
                              <X className="h-4 w-4" />
                            </IconBtn>
                          </>
                        ) : (
                          <>
                            <IconBtn onClick={() => startEdit(a)} label="Edit">
                              <Pencil className="h-4 w-4" />
                            </IconBtn>
                            <IconBtn
                              onClick={() => setActorDisabled(a.id, !a.disabled)}
                              disabled={!a.disabled && isCurrent}
                              tone={a.disabled ? "primary" : "warning"}
                              label={a.disabled ? "Enable" : "Disable"}
                            >
                              {a.disabled ? <Power className="h-4 w-4" /> : <PowerOff className="h-4 w-4" />}
                            </IconBtn>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border px-5 py-2.5 text-[11px] text-muted-foreground">
          You can't disable the actor you're currently acting as — switch in the sidebar first.
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 font-display text-2xl font-semibold">{value}</div>
    </div>
  );
}

function IconBtn({
  children, onClick, disabled, tone = "default", label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "primary" | "warning";
  label: string;
}) {
  const toneCls =
    tone === "primary"
      ? "border-ai/40 bg-ai/10 text-ai hover:bg-ai/20"
      : tone === "warning"
      ? "border-warning/40 bg-warning/10 text-warning hover:bg-warning/20"
      : "border-border bg-card text-muted-foreground hover:text-foreground";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${toneCls} disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  );
}
