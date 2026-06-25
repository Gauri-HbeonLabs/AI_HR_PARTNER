import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ArrowLeft, Mail, Phone, MapPin, Calendar, Briefcase, Building2, Shield, Laptop, Smartphone, KeyRound, Headphones, AlertTriangle, CheckCircle2, Clock, Pencil, Save, X, RotateCcw, History, ArrowRight, FileX2, Search, Download, FileSpreadsheet, FileText, FileType2 } from "lucide-react";
import { getEmployee, useEmployee, updateEmployee, resetEmployee, useAudit, type Employee, type EmployeeStatus, type AuditEntry } from "@/lib/employees";
import { useCurrentActor, actorLabel } from "@/lib/currentActor";
import { exportAuditCsv, exportAuditXls, exportAuditPdf } from "@/lib/auditExport";

export const Route = createFileRoute("/employees/$id")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.id} · Employee · OnCloud HCM` },
      { name: "description", content: `Drill-down record for employee ${params.id}: profile, attendance, leave and asset history.` },
    ],
  }),
  loader: ({ params }) => {
    const emp = getEmployee(params.id);
    if (!emp) throw notFound();
    return { emp };
  },
  notFoundComponent: () => (
    <div className="rounded-2xl border border-border bg-card p-10 text-center">
      <h1 className="font-display text-2xl font-semibold">Employee not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">This record may have been archived or merged.</p>
      <Link to="/employees" className="mt-4 inline-flex items-center gap-1 text-sm text-ai hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to directory
      </Link>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-sm">{error.message}</div>
  ),
  component: Detail,
});

const TABS = ["Profile", "Attendance", "Leave", "Assets", "Audit"] as const;
type Tab = (typeof TABS)[number];

// ---- Mock per-employee history (deterministic from id) ----
function hash(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}
function attendance(id: string) {
  const seed = hash(id);
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return Array.from({ length: 14 }).map((_, i) => {
    const r = (seed + i * 17) % 100;
    const status = r < 80 ? "Present" : r < 90 ? "WFH" : r < 95 ? "Leave" : "Absent";
    const inH = 8 + ((seed + i) % 3);
    const outH = 17 + ((seed + i * 3) % 3);
    return {
      date: `${(i + 1).toString().padStart(2, "0")} May`,
      day: days[i % 6],
      status,
      punchIn: status === "Leave" || status === "Absent" ? "—" : `${inH.toString().padStart(2, "0")}:${((seed + i) % 60).toString().padStart(2, "0")}`,
      punchOut: status === "Leave" || status === "Absent" ? "—" : `${outH.toString().padStart(2, "0")}:${((seed + i * 7) % 60).toString().padStart(2, "0")}`,
      hours: status === "Leave" || status === "Absent" ? 0 : Math.round((outH - inH + Math.random()) * 10) / 10,
    };
  });
}
function leaves(id: string) {
  const seed = hash(id);
  const earned = 18 - (seed % 6);
  const sick = 12 - (seed % 4);
  const casual = 8 - (seed % 3);
  return {
    balances: [
      { type: "Earned Leave", balance: earned, accrued: 24, used: 24 - earned, color: "bg-ai" },
      { type: "Sick Leave", balance: sick, accrued: 12, used: 12 - sick, color: "bg-warning" },
      { type: "Casual Leave", balance: casual, accrued: 12, used: 12 - casual, color: "bg-success" },
      { type: "Comp Off", balance: (seed % 3), accrued: 4, used: 4 - (seed % 3), color: "bg-primary" },
    ],
    history: [
      { id: "LV-2041", type: "Earned", from: "12 Apr 2026", to: "16 Apr 2026", days: 5, status: "Approved", approver: "Aarav Mehta" },
      { id: "LV-1998", type: "Sick", from: "03 Mar 2026", to: "03 Mar 2026", days: 1, status: "Approved", approver: "Auto" },
      { id: "LV-1872", type: "Casual", from: "14 Feb 2026", to: "14 Feb 2026", days: 1, status: "Approved", approver: "Aarav Mehta" },
      { id: "LV-1755", type: "Earned", from: "27 Dec 2025", to: "31 Dec 2025", days: 5, status: "Approved", approver: "Aarav Mehta" },
      { id: "LV-2099", type: "Sick", from: "06 May 2026", to: "07 May 2026", days: 2, status: "Pending", approver: "Aarav Mehta" },
    ],
  };
}
function assets(id: string) {
  const seed = hash(id);
  const tag = (seed % 9000) + 1000;
  return [
    { tag: `LAP-${tag}`, name: "MacBook Pro 14” M3", icon: Laptop, issued: "08 Mar 2024", condition: "Good", value: "₹2,14,000", status: "Assigned" },
    { tag: `MOB-${tag + 1}`, name: "iPhone 14 (Company)", icon: Smartphone, issued: "08 Mar 2024", condition: "Good", value: "₹71,900", status: "Assigned" },
    { tag: `ACC-${tag + 2}`, name: "Yubikey 5C NFC", icon: KeyRound, issued: "08 Mar 2024", condition: "New", value: "₹4,800", status: "Assigned" },
    { tag: `AUD-${tag + 3}`, name: "Sony WH-1000XM4", icon: Headphones, issued: "12 Sep 2023", condition: "Worn", value: "₹24,990", status: "Returned" },
  ];
}

function Detail() {
  const { emp: loaded } = Route.useLoaderData();
  const live = useEmployee(loaded.id);
  const emp = live ?? loaded;
  const [tab, setTab] = useState<Tab>("Profile");
  const [editing, setEditing] = useState(false);

  return (
    <div className="space-y-6">
      <Link to="/employees" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to directory
      </Link>

      {/* Hero */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="h-20 bg-gradient-ai/80" />
        <div className="flex flex-col gap-4 px-6 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="flex items-end gap-4">
            <div className="-mt-10 h-20 w-20 rounded-full border-4 border-card bg-gradient-ai shadow-glow" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-2xl font-semibold">{emp.n}</h1>
                <StatusPill status={emp.status} />
              </div>
              <p className="text-sm text-muted-foreground">{emp.role} · {emp.dept}</p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">{emp.id}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a href={`mailto:${emp.email}`} className="inline-flex items-center gap-1 rounded-md bg-secondary px-2.5 py-1.5 text-muted-foreground hover:text-foreground"><Mail className="h-3.5 w-3.5" />{emp.email}</a>
            <a href={`tel:${emp.phone}`} className="inline-flex items-center gap-1 rounded-md bg-secondary px-2.5 py-1.5 text-muted-foreground hover:text-foreground"><Phone className="h-3.5 w-3.5" />{emp.phone}</a>
            <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2.5 py-1.5 text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{emp.loc}</span>
            {tab === "Profile" && !editing && (
              <button
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-gradient-ai px-3 py-1.5 text-xs font-medium text-white shadow-glow"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit profile
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg border border-border bg-card p-1">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); if (t !== "Profile") setEditing(false); }}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition ${tab === t ? "bg-gradient-ai text-white shadow-glow" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Profile" && (editing
        ? <ProfileEditForm emp={emp} onCancel={() => setEditing(false)} onSaved={() => setEditing(false)} />
        : <ProfileTab emp={emp} />)}
      {tab === "Attendance" && <AttendanceTab id={emp.id} />}
      {tab === "Leave" && <LeaveTab id={emp.id} />}
      {tab === "Assets" && <AssetsTab id={emp.id} />}
      {tab === "Audit" && <AuditTab id={emp.id} name={emp.n} />}
    </div>
  );
}

function StatusPill({ status }: { status: EmployeeStatus }) {
  const cls =
    status === "Active" ? "bg-success/15 text-success-foreground" :
    status === "Probation" ? "bg-warning/20 text-warning-foreground" :
    "bg-muted text-muted-foreground";
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${cls}`}>{status}</span>;
}

function Field({ icon: Icon, label, value }: { icon: any; label: string; value?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />{label}
      </div>
      <div className="mt-1 text-sm font-medium">{value ?? "—"}</div>
    </div>
  );
}

function ProfileTab({ emp }: { emp: Employee }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Field icon={Calendar} label="Date of joining" value={emp.joined} />
      <Field icon={Briefcase} label="Reporting manager" value={emp.manager} />
      <Field icon={Building2} label="Band" value={emp.band} />
      <Field icon={Shield} label="CTC (annual)" value={emp.ctc} />
      <Field icon={Shield} label="UAN" value={emp.uan} />
      <Field icon={Shield} label="PF account" value={emp.pf} />
      <Field icon={Shield} label="ESIC number" value={emp.esic} />
      <Field icon={MapPin} label="Work location" value={emp.loc} />
      <Field icon={Briefcase} label="Department" value={emp.dept} />
    </div>
  );
}

const STATUSES: EmployeeStatus[] = ["Active", "Probation", "On Leave"];

const editSchema = z.object({
  email: z.string().trim().email("Invalid email").max(255),
  phone: z.string().trim().min(7, "Phone too short").max(20, "Phone too long")
    .regex(/^[+\d\s\-()]+$/, "Only digits, spaces and + - ( )"),
  loc: z.string().trim().min(2, "Location required").max(80),
  manager: z.string().trim().max(80).optional().or(z.literal("")),
  band: z.string().trim().max(60).optional().or(z.literal("")),
  status: z.enum(["Active", "Probation", "On Leave"]),
});
type EditValues = z.infer<typeof editSchema>;

function ProfileEditForm({ emp, onCancel, onSaved }: { emp: Employee; onCancel: () => void; onSaved: () => void }) {
  const actor = useCurrentActor();
  const actorString = actorLabel(actor);
  const [values, setValues] = useState<EditValues>({
    email: emp.email ?? "",
    phone: emp.phone ?? "",
    loc: emp.loc,
    manager: emp.manager ?? "",
    band: emp.band ?? "",
    status: emp.status,
  });
  const [errors, setErrors] = useState<Partial<Record<keyof EditValues, string>>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Reset on employee change
  useEffect(() => {
    setValues({
      email: emp.email ?? "",
      phone: emp.phone ?? "",
      loc: emp.loc,
      manager: emp.manager ?? "",
      band: emp.band ?? "",
      status: emp.status,
    });
    setErrors({});
    setSaved(false);
  }, [emp.id]);

  const set = <K extends keyof EditValues>(k: K, v: EditValues[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setSaved(false);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = editSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<keyof EditValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as keyof EditValues;
        if (!next[k]) next[k] = issue.message;
      }
      setErrors(next);
      return;
    }
    setSaving(true);
    // Simulated async save
    setTimeout(() => {
      updateEmployee(emp.id, {
        email: parsed.data.email,
        phone: parsed.data.phone,
        loc: parsed.data.loc,
        manager: parsed.data.manager || "—",
        band: parsed.data.band || undefined,
        status: parsed.data.status,
      }, actorString);
      setSaving(false);
      setSaved(true);
      setTimeout(onSaved, 600);
    }, 350);
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Edit HR fields</h2>
          <p className="text-xs text-muted-foreground">Changes are validated and applied to the live record.</p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-ai/30 bg-ai/10 px-2.5 py-1 text-[11px] font-medium text-ai"
            title="Audit entries will record this user as the actor"
          >
            <span className="grid h-4 w-4 place-items-center rounded-full bg-gradient-ai text-[8px] font-semibold text-white">
              {actor.initials}
            </span>
            Acting as {actor.name}
          </span>
          <button
            type="button"
            onClick={() => { resetEmployee(emp.id, actorString); onCancel(); }}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            title="Discard all overrides for this employee"
          >
            <RotateCcw className="h-3 w-3" /> Reset to original
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Input label="Work email" icon={Mail} value={values.email} onChange={(v) => set("email", v)} error={errors.email} type="email" placeholder="name@oncloud.in" />
        <Input label="Phone" icon={Phone} value={values.phone} onChange={(v) => set("phone", v)} error={errors.phone} placeholder="+91 ..." />
        <Input label="Work location" icon={MapPin} value={values.loc} onChange={(v) => set("loc", v)} error={errors.loc} />
        <Input label="Reporting manager" icon={Briefcase} value={values.manager ?? ""} onChange={(v) => set("manager", v)} error={errors.manager} placeholder="Full name or —" />
        <Input label="Band" icon={Building2} value={values.band ?? ""} onChange={(v) => set("band", v)} error={errors.band} placeholder="L4, L5 — Senior, ..." />
        <Select label="Employment status" icon={Shield} value={values.status} onChange={(v) => set("status", v as EmployeeStatus)} options={STATUSES} error={errors.status} />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-4 text-sm font-medium text-white shadow-glow disabled:opacity-60"
        >
          <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save changes"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"
        >
          <X className="h-4 w-4" /> Cancel
        </button>
        {saved && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
            <CheckCircle2 className="h-3.5 w-3.5" /> Saved · audit log entry created
          </span>
        )}
      </div>
    </form>
  );
}

function Input({ label, icon: Icon, value, onChange, error, type = "text", placeholder }: {
  label: string; icon: any; value: string; onChange: (v: string) => void; error?: string; type?: string; placeholder?: string;
}) {
  return (
    <div>
      <label className="mb-1 flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={255}
        aria-invalid={!!error}
        className={`h-10 w-full rounded-md border bg-background px-3 text-sm outline-none transition focus:border-ai ${error ? "border-destructive/60" : "border-border"}`}
      />
      {error && <p className="mt-1 flex items-center gap-1 text-[11px] text-destructive"><AlertTriangle className="h-3 w-3" />{error}</p>}
    </div>
  );
}

function Select({ label, icon: Icon, value, onChange, options, error }: {
  label: string; icon: any; value: string; onChange: (v: string) => void; options: readonly string[]; error?: string;
}) {
  return (
    <div>
      <label className="mb-1 flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 w-full rounded-md border bg-background px-3 text-sm outline-none transition focus:border-ai ${error ? "border-destructive/60" : "border-border"}`}
      >
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      {error && <p className="mt-1 text-[11px] text-destructive">{error}</p>}
    </div>
  );
}

function AttendanceTab({ id }: { id: string }) {
  const rows = attendance(id);
  const present = rows.filter((r) => r.status === "Present" || r.status === "WFH").length;
  const totalH = rows.reduce((a, r) => a + r.hours, 0).toFixed(1);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Days present (last 14)" value={`${present}/14`} />
        <Stat label="Hours logged" value={`${totalH}h`} />
        <Stat label="Avg punch-in" value="09:14" />
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Day</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Punch in</th><th className="px-4 py-2">Punch out</th><th className="px-4 py-2 text-right">Hours</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2 font-medium">{r.date}</td>
                <td className="px-4 py-2 text-muted-foreground">{r.day}</td>
                <td className="px-4 py-2">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                    r.status === "Present" ? "bg-success/15 text-success-foreground" :
                    r.status === "WFH" ? "bg-ai/15 text-ai" :
                    r.status === "Leave" ? "bg-warning/15 text-warning-foreground" :
                    "bg-destructive/15 text-destructive-foreground"
                  }`}>
                    {r.status === "Present" || r.status === "WFH" ? <CheckCircle2 className="h-3 w-3" /> :
                     r.status === "Leave" ? <Clock className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    {r.status}
                  </span>
                </td>
                <td className="px-4 py-2 font-mono text-xs">{r.punchIn}</td>
                <td className="px-4 py-2 font-mono text-xs">{r.punchOut}</td>
                <td className="px-4 py-2 text-right font-mono text-xs">{r.hours.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LeaveTab({ id }: { id: string }) {
  const data = leaves(id);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        {data.balances.map((b) => (
          <div key={b.type} className="rounded-xl border border-border bg-card p-4">
            <div className="text-xs text-muted-foreground">{b.type}</div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-display text-2xl font-semibold">{b.balance}</span>
              <span className="text-xs text-muted-foreground">/ {b.accrued} days</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div className={`h-full ${b.color}`} style={{ width: `${(b.balance / b.accrued) * 100}%` }} />
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground">{b.used} used this year</div>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr><th className="px-4 py-2">Request</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">From</th><th className="px-4 py-2">To</th><th className="px-4 py-2">Days</th><th className="px-4 py-2">Approver</th><th className="px-4 py-2">Status</th></tr>
          </thead>
          <tbody>
            {data.history.map((h) => (
              <tr key={h.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2 font-mono text-xs">{h.id}</td>
                <td className="px-4 py-2">{h.type}</td>
                <td className="px-4 py-2 text-muted-foreground">{h.from}</td>
                <td className="px-4 py-2 text-muted-foreground">{h.to}</td>
                <td className="px-4 py-2">{h.days}</td>
                <td className="px-4 py-2 text-muted-foreground">{h.approver}</td>
                <td className="px-4 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${h.status === "Approved" ? "bg-success/15 text-success-foreground" : "bg-warning/15 text-warning-foreground"}`}>{h.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AssetsTab({ id }: { id: string }) {
  const items = assets(id);
  const value = items.filter((i) => i.status === "Assigned").reduce((a, i) => a + Number(i.value.replace(/[^\d]/g, "")), 0);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Active assets" value={String(items.filter((i) => i.status === "Assigned").length)} />
        <Stat label="Total assigned value" value={`₹${value.toLocaleString("en-IN")}`} />
        <Stat label="Pending returns" value="0" />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((a) => {
          const Icon = a.icon;
          return (
            <div key={a.tag} className="flex items-start gap-4 rounded-xl border border-border bg-card p-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-ai/10 text-ai">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <div className="font-medium">{a.name}</div>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${a.status === "Assigned" ? "bg-success/15 text-success-foreground" : "bg-muted text-muted-foreground"}`}>{a.status}</span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{a.tag}</div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                  <div><div className="text-[10px] uppercase">Issued</div><div className="text-foreground">{a.issued}</div></div>
                  <div><div className="text-[10px] uppercase">Condition</div><div className="text-foreground">{a.condition}</div></div>
                  <div><div className="text-[10px] uppercase">Value</div><div className="text-foreground">{a.value}</div></div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 font-display text-2xl font-semibold">{value}</div>
    </div>
  );
}

function formatTs(ts: number) {
  const d = new Date(ts);
  const date = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const time = d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
  return { date, time };
}

function relTime(ts: number) {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function toDateInput(ts: number) {
  const d = new Date(ts);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type ExportFormat = "csv" | "xls" | "pdf";
const EXPORT_FORMAT_KEY = "oncloud:audit-export-format:v1";
const FILTERS_KEY = "oncloud:audit-filters:v1";

function loadExportFormat(): ExportFormat {
  if (typeof window === "undefined") return "csv";
  const v = window.localStorage.getItem(EXPORT_FORMAT_KEY);
  return v === "xls" || v === "pdf" || v === "csv" ? v : "csv";
}

type SavedFilters = {
  query: string;
  fieldFilter: string;
  actorFilter: string;
  actionFilter: "__all" | "update" | "reset";
  from: string;
  to: string;
};
const DEFAULT_FILTERS: SavedFilters = {
  query: "", fieldFilter: "__all", actorFilter: "__all", actionFilter: "__all", from: "", to: "",
};

function loadFilters(): SavedFilters {
  if (typeof window === "undefined") return DEFAULT_FILTERS;
  try {
    const raw = window.localStorage.getItem(FILTERS_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const p = JSON.parse(raw);
    return {
      query: typeof p.query === "string" ? p.query : "",
      fieldFilter: typeof p.fieldFilter === "string" ? p.fieldFilter : "__all",
      actorFilter: typeof p.actorFilter === "string" ? p.actorFilter : "__all",
      actionFilter: p.actionFilter === "update" || p.actionFilter === "reset" ? p.actionFilter : "__all",
      from: typeof p.from === "string" ? p.from : "",
      to: typeof p.to === "string" ? p.to : "",
    };
  } catch { return DEFAULT_FILTERS; }
}

function AuditTab({ id, name }: { id: string; name: string }) {
  const entries = useAudit(id);
  const initial = loadFilters();
  const [query, setQuery] = useState(initial.query);
  const [fieldFilter, setFieldFilter] = useState<string>(initial.fieldFilter);
  const [actorFilter, setActorFilter] = useState<string>(initial.actorFilter);
  const [actionFilter, setActionFilter] = useState<"__all" | "update" | "reset">(initial.actionFilter);
  const [from, setFrom] = useState<string>(initial.from);
  const [to, setTo] = useState<string>(initial.to);
  const [exportFormat, setExportFormat] = useState<ExportFormat>(loadExportFormat);

  useEffect(() => {
    // Validate dates inline so we never persist an invalid from/to pair.
    const today = new Date(); today.setHours(23, 59, 59, 999);
    const fMs = from ? new Date(from + "T00:00:00").getTime() : NaN;
    const tMs = to ? new Date(to + "T23:59:59.999").getTime() : NaN;
    const dateInvalid =
      (!!from && Number.isNaN(fMs)) ||
      (!!to && Number.isNaN(tMs)) ||
      (!!from && fMs > today.getTime()) ||
      (!!to && tMs > today.getTime() + 24 * 60 * 60 * 1000) ||
      (!!from && !!to && fMs > tMs);

    try {
      let prevFrom = "";
      let prevTo = "";
      if (dateInvalid) {
        const raw = window.localStorage.getItem(FILTERS_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          prevFrom = typeof p.from === "string" ? p.from : "";
          prevTo = typeof p.to === "string" ? p.to : "";
        }
      }
      window.localStorage.setItem(FILTERS_KEY, JSON.stringify({
        query,
        fieldFilter,
        actorFilter,
        actionFilter,
        from: dateInvalid ? prevFrom : from,
        to: dateInvalid ? prevTo : to,
      }));
    } catch { /* ignore */ }
  }, [query, fieldFilter, actorFilter, actionFilter, from, to]);

  const runExport = (fmt: ExportFormat) => {
    setExportFormat(fmt);
    try { window.localStorage.setItem(EXPORT_FORMAT_KEY, fmt); } catch { /* ignore */ }
    if (fmt === "csv") exportAuditCsv(filtered, id, name);
    else if (fmt === "xls") exportAuditXls(filtered, id, name);
    else exportAuditPdf(filtered, id, name);
  };


  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
        <FileX2 className="mx-auto h-8 w-8 text-muted-foreground/60" />
        <h3 className="mt-3 font-display text-lg font-semibold">No edits recorded</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Every saved change to this employee will appear here with the field, old and new values, timestamp, and actor.
        </p>
      </div>
    );
  }

  const fieldOptions = Array.from(new Set(entries.map((e) => e.fieldLabel))).sort();
  const actorOptions = Array.from(new Set(entries.map((e) => e.actor))).sort();

  const todayMs = (() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); })();
  const fromMs = from ? new Date(from + "T00:00:00").getTime() : NaN;
  const toMs = to ? new Date(to + "T23:59:59.999").getTime() : NaN;
  let dateError = "";
  if (from && Number.isNaN(fromMs)) dateError = "From date is invalid.";
  else if (to && Number.isNaN(toMs)) dateError = "To date is invalid.";
  else if (from && fromMs > todayMs) dateError = "From date can't be in the future.";
  else if (to && toMs > todayMs + 24 * 60 * 60 * 1000) dateError = "To date can't be in the future.";
  else if (from && to && fromMs > toMs) dateError = "From date must be on or before To date.";

  const fromTs = from && !dateError ? fromMs : -Infinity;
  const toTs = to && !dateError ? toMs : Infinity;
  const q = query.trim().toLowerCase();

  const filtered = entries.filter((e) => {
    if (fieldFilter !== "__all" && e.fieldLabel !== fieldFilter) return false;
    if (actorFilter !== "__all" && e.actor !== actorFilter) return false;
    if (actionFilter !== "__all" && e.action !== actionFilter) return false;
    if (e.ts < fromTs || e.ts > toTs) return false;
    if (q) {
      const hay = `${e.fieldLabel} ${e.oldValue} ${e.newValue} ${e.actor}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const updates = filtered.filter((e) => e.action === "update").length;
  const resets = filtered.filter((e) => e.action === "reset").length;
  const lastActor = entries[0].actor;
  const lastTs = relTime(entries[0].ts);
  const hasFilters = query !== "" || fieldFilter !== "__all" || actorFilter !== "__all" || actionFilter !== "__all" || from !== "" || to !== "";

  // Group filtered entries by timestamp (same save event) for a cleaner timeline.
  const groups = new Map<number, AuditEntry[]>();
  for (const e of filtered) {
    const arr = groups.get(e.ts) ?? [];
    arr.push(e);
    groups.set(e.ts, arr);
  }

  const clearAll = () => {
    setQuery(""); setFieldFilter("__all"); setActorFilter("__all"); setActionFilter("__all"); setFrom(""); setTo("");
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label={hasFilters ? "Matching events" : "Total events"} value={`${filtered.length}${hasFilters ? ` / ${entries.length}` : ""}`} />
        <Stat label="Field updates" value={String(updates)} />
        <Stat label="Last change" value={lastTs} />
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
        <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_1fr_1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search field, value or actor…"
              className="h-9 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-ai"
            />
          </div>

          <select
            value={fieldFilter}
            onChange={(e) => setFieldFilter(e.target.value)}
            className="h-9 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai"
            aria-label="Filter by field"
          >
            <option value="__all">All fields</option>
            {fieldOptions.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="h-9 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai"
            aria-label="Filter by actor"
          >
            <option value="__all">All actors</option>
            {actorOptions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as "__all" | "update" | "reset")}
            className="h-9 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-ai"
            aria-label="Filter by action type"
          >
            <option value="__all">All actions</option>
            <option value="update">Updates only</option>
            <option value="reset">Resets only</option>
          </select>

          <input
            type="date"
            value={from}
            max={toDateInput(Date.now())}
            onChange={(e) => setFrom(e.target.value)}
            aria-label="From date"
            aria-invalid={!!dateError}
            className={`h-9 rounded-md border bg-background px-2 text-sm outline-none focus:border-ai ${dateError ? "border-destructive focus:border-destructive" : "border-border"}`}
          />
          <input
            type="date"
            value={to}
            max={toDateInput(Date.now())}
            onChange={(e) => setTo(e.target.value)}
            aria-label="To date"
            aria-invalid={!!dateError}
            className={`h-9 rounded-md border bg-background px-2 text-sm outline-none focus:border-ai ${dateError ? "border-destructive focus:border-destructive" : "border-border"}`}
          />

          <button
            type="button"
            onClick={clearAll}
            disabled={!hasFilters && !dateError}
            title="Reset all audit filters to defaults"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:border-ai/50 hover:text-ai disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset filters
          </button>
        </div>

        {dateError && (
          <div role="alert" className="mt-3 flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{dateError}</span>
            <button
              type="button"
              onClick={() => { setFrom(""); setTo(""); }}
              className="ml-auto font-medium underline-offset-2 hover:underline"
            >
              Reset dates
            </button>
          </div>
        )}

        {hasFilters && (
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            {query && <FilterChip label={`“${query}”`} onClear={() => setQuery("")} />}
            {fieldFilter !== "__all" && <FilterChip label={`Field: ${fieldFilter}`} onClear={() => setFieldFilter("__all")} />}
            {actorFilter !== "__all" && <FilterChip label={`Actor: ${actorFilter}`} onClear={() => setActorFilter("__all")} />}
            {actionFilter !== "__all" && <FilterChip label={`Action: ${actionFilter === "update" ? "Updates" : "Resets"}`} onClear={() => setActionFilter("__all")} />}
            {from && <FilterChip label={`From ${from}`} onClear={() => setFrom("")} />}
            {to && <FilterChip label={`To ${to}`} onClear={() => setTo("")} />}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-ai" />
            <h3 className="font-display text-base font-semibold">Audit log</h3>
            <span className="text-xs text-muted-foreground">· last edited by {lastActor}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {resets > 0 ? `${resets} reset · ${updates} updates` : `${updates} updates`}
            </span>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => runExport(exportFormat)}
              title={`Export as ${exportFormat.toUpperCase()} (your last choice)`}
              className="inline-flex items-center gap-1.5 rounded-md bg-gradient-ai px-2.5 py-1 text-[11px] font-medium text-white shadow-glow disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> Export {exportFormat.toUpperCase()}
            </button>
            <div className="flex items-center overflow-hidden rounded-md border border-border">
              <span className="flex items-center gap-1 border-r border-border bg-muted/40 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Format
              </span>
              <ExportBtn disabled={filtered.length === 0} onClick={() => runExport("csv")} label="Download as CSV" active={exportFormat === "csv"}>
                <FileText className="h-3.5 w-3.5" /> CSV
              </ExportBtn>
              <ExportBtn disabled={filtered.length === 0} onClick={() => runExport("xls")} label="Download as Excel (.xls)" active={exportFormat === "xls"}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> XLS
              </ExportBtn>
              <ExportBtn disabled={filtered.length === 0} onClick={() => runExport("pdf")} label="Open print view to save as PDF" active={exportFormat === "pdf"}>
                <FileType2 className="h-3.5 w-3.5" /> PDF
              </ExportBtn>
            </div>
          </div>
        </div>

        {groups.size === 0 ? (
          <div className="px-5 py-10 text-center">
            <FileX2 className="mx-auto h-7 w-7 text-muted-foreground/60" />
            <p className="mt-2 text-sm text-muted-foreground">No entries match the current filters.</p>
            <button onClick={clearAll} className="mt-2 text-xs font-medium text-ai hover:underline">Clear filters</button>
          </div>
        ) : (
          <ol className="divide-y divide-border">
            {[...groups.entries()]
              .sort((a, b) => b[0] - a[0])
              .map(([ts, items]) => {
                const { date, time } = formatTs(ts);
                const actor = items[0].actor;
                const isReset = items[0].action === "reset";
                return (
                  <li key={ts} className="px-5 py-4">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${isReset ? "bg-warning/15 text-warning-foreground" : "bg-ai/10 text-ai"}`}>
                        {isReset ? <RotateCcw className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
                        {isReset ? "Reset" : "Edit"}
                      </span>
                      <span className="text-sm font-medium">{actor}</span>
                      <span className="text-xs text-muted-foreground">·</span>
                      <span className="text-xs text-muted-foreground">{date} at {time} IST</span>
                      <span className="ml-auto font-mono text-[10px] text-muted-foreground">{relTime(ts)}</span>
                    </div>

                    <div className="mt-3 overflow-hidden rounded-lg border border-border">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/40 text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                          <tr>
                            <th className="px-3 py-1.5 w-44">Field</th>
                            <th className="px-3 py-1.5">Old value</th>
                            <th className="px-3 py-1.5 w-6"></th>
                            <th className="px-3 py-1.5">New value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((e) => (
                            <tr key={e.id} className="border-t border-border/60">
                              <td className="px-3 py-2 font-medium">
                                <Highlight text={e.fieldLabel} q={q} />
                              </td>
                              <td className="px-3 py-2 align-top">
                                <span className="rounded bg-destructive/10 px-1.5 py-0.5 font-mono text-xs text-destructive line-through decoration-destructive/40">
                                  <Highlight text={e.oldValue} q={q} />
                                </span>
                              </td>
                              <td className="px-3 py-2 text-muted-foreground">
                                <ArrowRight className="h-3.5 w-3.5" />
                              </td>
                              <td className="px-3 py-2 align-top">
                                <span className="rounded bg-success/10 px-1.5 py-0.5 font-mono text-xs text-success-foreground">
                                  <Highlight text={e.newValue} q={q} />
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </li>
                );
              })}
          </ol>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        Audit trail is persisted locally for this prototype. In production, every entry is appended to an immutable
        ledger with cryptographic integrity for Shram Suvidha and DPDP Act 2023 inspection readiness.
      </p>
    </div>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-ai/30 bg-ai/10 px-2 py-0.5 text-ai">
      {label}
      <button onClick={onClear} className="opacity-70 hover:opacity-100" aria-label={`Clear ${label}`}>
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-ai/30 px-0.5 text-foreground">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );

}

function ExportBtn({
  children, onClick, disabled, label, active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`inline-flex items-center gap-1 border-r border-border px-2 py-1 text-[11px] font-medium last:border-r-0 disabled:cursor-not-allowed disabled:opacity-40 ${active ? "bg-ai/15 text-ai" : "bg-card text-muted-foreground hover:bg-ai/10 hover:text-ai"} disabled:hover:bg-card disabled:hover:text-muted-foreground`}
    >
      {children}
    </button>
  );
}
