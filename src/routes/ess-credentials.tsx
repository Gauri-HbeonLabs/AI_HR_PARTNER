import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { employees } from "@/lib/employees";
import {
  generateTempPassword, removeCredential, setEnabled, upsertCredential,
  useCredentials, type EssRole, type EssCredential,
} from "@/lib/essAuth";
import { ensureSeedCredentials } from "@/lib/essAuth";
import {
  KeyRound, Plus, Search, ShieldCheck, ShieldOff, Copy, Trash2, Check, RefreshCcw,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/ess-credentials")({
  head: () => ({
    meta: [
      { title: "ESS Login Credentials · OnCloud HCM" },
      { name: "description", content: "Create and manage Employee Self Service portal logins for every employee." },
    ],
  }),
  loader: async () => { await ensureSeedCredentials(); return null; },
  component: EssCredentialsPage,
});

const ROLE_LABELS: Record<EssRole, string> = {
  employee: "Employee",
  manager: "Manager",
  "hr-admin": "HR Admin",
};

function EssCredentialsPage() {
  const creds = useCredentials();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [selectedEmp, setSelectedEmp] = useState<string>("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<EssRole>("employee");
  const [mustReset, setMustReset] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState<{ empId: string; password: string } | null>(null);

  const credByEmp = useMemo(() => {
    const map = new Map<string, EssCredential>();
    for (const c of creds) map.set(c.empId, c);
    return map;
  }, [creds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) =>
      e.n.toLowerCase().includes(q) || e.id.toLowerCase().includes(q) ||
      (e.email ?? "").toLowerCase().includes(q) || e.dept.toLowerCase().includes(q),
    );
  }, [query]);

  const withCreds = creds.length;
  const withoutCreds = employees.length - withCreds;

  function pickEmp(empId: string) {
    const e = employees.find((x) => x.id === empId);
    setSelectedEmp(empId);
    setEmail(e?.email ?? "");
    setPassword(generateTempPassword());
    setRole("employee");
    setMustReset(true);
    setCreating(true);
  }

  async function submitCreate() {
    if (!selectedEmp) return;
    setBusy(true);
    try {
      await upsertCredential({ empId: selectedEmp, email, password, role, mustReset });
      setRevealed({ empId: selectedEmp, password });
      toast.success(`Login created for ${selectedEmp}`);
      setCreating(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create login");
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(c: EssCredential) {
    const next = generateTempPassword();
    try {
      await upsertCredential({ empId: c.empId, email: c.email, password: next, role: c.role, enabled: c.enabled, mustReset: true });
      setRevealed({ empId: c.empId, password: next });
      toast.success(`New temporary password generated for ${c.empId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    }
  }

  function copy(text: string) {
    void navigator.clipboard?.writeText(text);
    toast.success("Copied to clipboard");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access · ESS portal"
        title="ESS login credentials"
        description="Provision and manage Employee Self Service logins. Credentials are stored locally in this browser for the prototype."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Total employees" value={String(employees.length)} icon={<KeyRound className="h-4 w-4" />} />
        <Stat label="Active logins" value={String(withCreds)} icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />} />
        <Stat label="Without login" value={String(withoutCreds)} icon={<ShieldOff className="h-4 w-4 text-amber-500" />} />
      </div>

      {revealed && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-emerald-200">
                <Check className="h-4 w-4" /> Temporary password for {revealed.empId}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Share this with the employee securely. They will be required to set a new password on first sign-in.
              </p>
              <div className="mt-2 inline-flex items-center gap-2 rounded-md bg-background/60 px-2.5 py-1.5 font-mono text-sm">
                {revealed.password}
                <button onClick={() => copy(revealed.password)} className="text-muted-foreground hover:text-foreground">
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <button onClick={() => setRevealed(null)} className="text-xs text-muted-foreground hover:text-foreground">Dismiss</button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-border/60 px-4 py-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, ID, email, department…"
              className="h-9 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-ring"
            />
          </div>
          <div className="text-xs text-muted-foreground">
            Demo seeded logins: <code>priya.nair@oncloud.in</code>, <code>vikram.singh@oncloud.in</code>,
            <code className="ml-1">anjali.reddy@oncloud.in</code> — password <code>oncloud123</code>.
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Employee</th>
                <th className="px-4 py-2 text-left font-medium">Email · login</th>
                <th className="px-4 py-2 text-left font-medium">Role</th>
                <th className="px-4 py-2 text-left font-medium">Status</th>
                <th className="px-4 py-2 text-left font-medium">Last login</th>
                <th className="px-4 py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.map((e) => {
                const c = credByEmp.get(e.id);
                return (
                  <tr key={e.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{e.n}</div>
                      <div className="text-xs text-muted-foreground">{e.id} · {e.dept}</div>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{c?.email ?? e.email ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      {c ? (
                        <select
                          value={c.role}
                          onChange={async (ev) => {
                            try {
                              await upsertCredential({ empId: c.empId, email: c.email, password: "", role: ev.target.value as EssRole, enabled: c.enabled });
                            } catch {
                              // password empty is rejected — instead patch via reset flow message
                              toast.message("Use reset password to change role securely.");
                            }
                          }}
                          className="h-7 rounded-md border border-border bg-background px-2 text-xs"
                          disabled
                          title="Role changes require resetting the password in this prototype."
                        >
                          {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      ) : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      {c ? (
                        c.enabled ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                            <ShieldCheck className="h-3 w-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                            <ShieldOff className="h-3 w-3" /> Disabled
                          </span>
                        )
                      ) : (
                        <span className="text-[11px] text-muted-foreground">No login</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {c?.lastLoginAt ? new Date(c.lastLoginAt).toLocaleString() : "Never"}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {!c ? (
                          <button
                            onClick={() => pickEmp(e.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                          >
                            <Plus className="h-3 w-3" /> Create login
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => resetPassword(c)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-xs hover:border-ai/60 hover:text-ai"
                              title="Generate a new temporary password"
                            >
                              <RefreshCcw className="h-3 w-3" /> Reset
                            </button>
                            <button
                              onClick={() => setEnabled(c.empId, !c.enabled)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-xs hover:border-amber-500/60"
                              title={c.enabled ? "Disable login" : "Enable login"}
                            >
                              {c.enabled ? <ShieldOff className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                              {c.enabled ? "Disable" : "Enable"}
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`Delete login for ${c.empId}? They will lose ESS access.`)) {
                                  removeCredential(c.empId);
                                  toast.success("Login removed");
                                }
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-xs text-destructive hover:border-destructive/60"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground">No employees match your search.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {creating && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-background/70 backdrop-blur">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-card">
            <h2 className="font-display text-lg font-semibold">Create ESS login</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              For employee <span className="font-medium text-foreground">{selectedEmp}</span>
            </p>
            <div className="mt-4 space-y-3 text-sm">
              <Field label="Login email">
                <input value={email} onChange={(e) => setEmail(e.target.value)} type="email"
                  className="h-9 w-full rounded-md border border-border bg-background px-3 outline-none focus:border-ring" />
              </Field>
              <Field label="Temporary password">
                <div className="flex gap-2">
                  <input value={password} onChange={(e) => setPassword(e.target.value)}
                    className="h-9 w-full rounded-md border border-border bg-background px-3 font-mono outline-none focus:border-ring" />
                  <button type="button" onClick={() => setPassword(generateTempPassword())}
                    className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-2 text-xs hover:border-ai/60">
                    <RefreshCcw className="h-3 w-3" /> Regenerate
                  </button>
                </div>
              </Field>
              <Field label="Role">
                <select value={role} onChange={(e) => setRole(e.target.value as EssRole)}
                  className="h-9 w-full rounded-md border border-border bg-background px-3 outline-none focus:border-ring">
                  {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={mustReset} onChange={(e) => setMustReset(e.target.checked)} />
                Require user to change password on first sign-in
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setCreating(false)} className="h-9 rounded-md border border-border px-3 text-sm">Cancel</button>
              <button onClick={submitCreate} disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60">
                <Plus className="h-3.5 w-3.5" /> {busy ? "Creating…" : "Create login"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>{icon}
      </div>
      <div className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
