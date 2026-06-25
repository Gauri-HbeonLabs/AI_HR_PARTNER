import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import {
  Wallet, FileCheck2, Receipt, Calculator, Download, Lock, AlertTriangle,
  Users, Layers, Settings2, FileText, Banknote, Plus, Play, Mail, Trash2,
  Printer, FileSpreadsheet, Briefcase,
} from "lucide-react";
import { useAllEmployees } from "@/lib/employees";
import {
  usePayGroups, useComponents, useExtras, useLoans, useMonthlyInputs, useRuns,
  PayrollAPI, runPayroll, parseCtcLpa, inr, buildForm16, exportAnnualReturn,
  type PayGroup, type PayComponent, type Loan, type Payslip, type IndianState,
  type Training, type PrevJob, type FamilyMember, type Nominee,
  PT_SLABS,
} from "@/lib/payrollStore";
import { downloadPayslipPdf, openPayslipPdf, buildPayslipPdf } from "@/lib/payslipPdf";
import {
  exportEmployeeMasterCsv, importEmployeeMasterCsv,
  exportMonthlyInputsCsv, importMonthlyInputsCsv,
  exportRunCsv, exportAllRunsCsv, downloadCsv, type ImportReport,
  employeeMasterTemplateCsv, monthlyInputsTemplateCsv, payrollRunsTemplateCsv,
} from "@/lib/payrollCsv";
import { toast } from "sonner";

function pickCsv(onText: (text: string, filename: string) => void) {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".csv,text/csv";
  inp.onchange = async () => {
    const f = inp.files?.[0]; if (!f) return;
    const text = await f.text();
    onText(text, f.name);
  };
  inp.click();
}

function reportToast(label: string, r: ImportReport) {
  const resolved = r.resolved ? ` · ${r.resolved} auto-matched` : "";
  if (r.errors.length) {
    toast.warning(`${label}: ${r.ok} imported · ${r.skipped} skipped${resolved}`, { description: r.errors.slice(0, 3).join(" · ") });
  } else {
    toast.success(`${label}: ${r.ok} rows imported${resolved}`);
  }
}

export const Route = createFileRoute("/payroll")({
  head: () => ({ meta: [{ title: "Payroll · OnCloud HCM" }, { name: "description", content: "India payroll engine — pay groups, components, statutory, payslips, Form 16." }] }),
  component: Payroll,
});

const TABS = [
  { k: "overview", label: "Overview", icon: Wallet },
  { k: "groups", label: "Pay groups", icon: Layers },
  { k: "components", label: "Components", icon: Settings2 },
  { k: "master", label: "Employee master", icon: Users },
  { k: "run", label: "Monthly run", icon: Play },
  { k: "payslip", label: "Payslip", icon: FileText },
  { k: "loans", label: "Loans & advances", icon: Banknote },
  { k: "reports", label: "Reports & Form 16", icon: FileSpreadsheet },
] as const;
type TabKey = (typeof TABS)[number]["k"];

function Payroll() {
  const [tab, setTab] = useState<TabKey>("overview");
  const runs = useRuns();
  const groups = usePayGroups();

  const latest = runs[runs.length - 1];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="India · FY 2026-27 · Compliance-by-Design"
        title="Payroll workbench"
        description="Pay groups, components, statutory engine, payslips, loans and Form 16 — fully configurable."
        actions={
          <>
            <button onClick={() => setTab("run")} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"><Calculator className="h-4 w-4" /> Run payroll</button>
            <button onClick={() => setTab("payslip")} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow"><Download className="h-4 w-4" /> Payslips</button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Latest gross" value={latest ? inr(latest.totals.gross) : "—"} icon={<Wallet className="h-5 w-5" />} accent="ai" footer={latest ? `${latest.cycle} · ${latest.totals.headcount} employees` : "Run a cycle"} />
        <StatCard label="PF + ESI" value={latest ? inr(latest.totals.pf + latest.totals.esi) : "—"} icon={<Receipt className="h-5 w-5" />} footer="EPFO + ESIC" />
        <StatCard label="TDS deducted" value={latest ? inr(latest.totals.tds) : "—"} icon={<FileCheck2 className="h-5 w-5" />} accent="success" footer="Form 24Q-ready" />
        <StatCard label="Pay groups" value={String(groups.length)} icon={<Lock className="h-5 w-5" />} accent="success" footer="Multi-state" />
      </div>

      {/* Tabs */}
      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.k;
            return (
              <button
                key={t.k}
                onClick={() => setTab(t.k)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${active ? "bg-ai/10 text-ai" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-6">
          {tab === "overview" && <OverviewTab />}
          {tab === "groups" && <PayGroupsTab />}
          {tab === "components" && <ComponentsTab />}
          {tab === "master" && <MasterTab />}
          {tab === "run" && <RunTab />}
          {tab === "payslip" && <PayslipTab />}
          {tab === "loans" && <LoansTab />}
          {tab === "reports" && <ReportsTab />}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Overview
// ─────────────────────────────────────────────────────────────────────

function OverviewTab() {
  const runs = useRuns();
  const groups = usePayGroups();
  const sorted = [...runs].sort((a, b) => b.cycle.localeCompare(a.cycle));
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold">Recent runs</h3>
          <p className="text-xs text-muted-foreground">Locked or disbursed cycles populate statutory exports automatically.</p>
        </div>
      </div>
      {sorted.length === 0 ? (
        <EmptyState icon={Wallet} title="No runs yet" body="Open the Monthly run tab and process a cycle to populate dashboards, payslips, and reports." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-secondary/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Cycle</th>
                <th className="px-3 py-3 font-medium">Group</th>
                <th className="px-3 py-3 font-medium">HC</th>
                <th className="px-3 py-3 font-medium">Gross</th>
                <th className="px-3 py-3 font-medium">PF</th>
                <th className="px-3 py-3 font-medium">ESI</th>
                <th className="px-3 py-3 font-medium">PT</th>
                <th className="px-3 py-3 font-medium">TDS</th>
                <th className="px-3 py-3 font-medium">Net</th>
                <th className="px-4 py-3 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {sorted.map((r) => {
                const g = groups.find((x) => x.id === r.payGroupId);
                return (
                  <tr key={r.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30">
                    <td className="px-4 py-3 font-sans font-medium">{r.cycle}</td>
                    <td className="px-3 py-3 font-sans text-xs text-muted-foreground">{g?.name ?? "—"}</td>
                    <td className="px-3 py-3">{r.totals.headcount}</td>
                    <td className="px-3 py-3">{inr(r.totals.gross)}</td>
                    <td className="px-3 py-3">{inr(r.totals.pf)}</td>
                    <td className="px-3 py-3">{inr(r.totals.esi)}</td>
                    <td className="px-3 py-3">{inr(r.totals.pt)}</td>
                    <td className="px-3 py-3">{inr(r.totals.tds)}</td>
                    <td className="px-3 py-3 font-semibold">{inr(r.totals.net)}</td>
                    <td className="px-4 py-3 text-right">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: "draft" | "locked" | "disbursed" }) {
  const cls =
    status === "draft" ? "bg-warning/20 text-warning-foreground" :
    status === "locked" ? "bg-ai/15 text-ai" :
    "bg-success/15 text-success-foreground";
  return <span className={`rounded-full px-2 py-0.5 font-sans text-xs font-medium ${cls}`}>{status[0].toUpperCase() + status.slice(1)}</span>;
}

function EmptyState({ icon: Icon, title, body }: { icon: typeof Wallet; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-secondary/20 px-6 py-12 text-center">
      <Icon className="mb-2 h-8 w-8 text-muted-foreground" />
      <div className="text-sm font-medium">{title}</div>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{body}</p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Pay groups
// ─────────────────────────────────────────────────────────────────────

const STATES: IndianState[] = ["Karnataka", "Maharashtra", "Tamil Nadu", "Telangana", "Delhi", "West Bengal", "Gujarat", "Kerala", "Andhra Pradesh", "Madhya Pradesh"];

function PayGroupsTab() {
  const groups = usePayGroups();
  const extras = useExtras();
  const [draft, setDraft] = useState<PayGroup | null>(null);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    Object.values(extras).forEach((e) => { if (e.payGroupId) c[e.payGroupId] = (c[e.payGroupId] ?? 0) + 1; });
    return c;
  }, [extras]);

  const saveDraft = () => {
    if (!draft) return;
    if (!draft.name.trim()) return;
    PayrollAPI.upsertGroup(draft);
    setDraft(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold">Pay groups</h3>
          <p className="text-xs text-muted-foreground">Each group has its own state (drives professional tax) and pay day.</p>
        </div>
        <button onClick={() => setDraft({ id: `PG-${Date.now().toString(36).toUpperCase()}`, name: "", cycle: "Monthly", payDay: 1, state: "Karnataka" })} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90"><Plus className="h-3.5 w-3.5" /> New group</button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <div key={g.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-medium">{g.name}</div>
                <div className="text-xs text-muted-foreground">{g.id} · {g.cycle} · Pay day {g.payDay} · {g.state}</div>
                {g.description && <p className="mt-1 text-xs">{g.description}</p>}
              </div>
              <span className="rounded-full bg-ai/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-ai">{counts[g.id] ?? 0} emp</span>
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={() => setDraft({ ...g })} className="rounded-md bg-secondary px-2.5 py-1 text-xs font-medium hover:bg-muted">Edit</button>
              <button onClick={() => { if (confirm("Delete pay group?")) PayrollAPI.deleteGroup(g.id); }} className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/20">Delete</button>
            </div>
          </div>
        ))}
      </div>

      {draft && (
        <div className="rounded-xl border border-ai/40 bg-ai/5 p-4">
          <div className="mb-2 text-sm font-semibold">{groups.find((g) => g.id === draft.id) ? "Edit group" : "New pay group"}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Name"><input className={inputCls} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="State"><select className={inputCls} value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value as IndianState })}>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="Pay day"><input type="number" min={1} max={28} className={inputCls} value={draft.payDay} onChange={(e) => setDraft({ ...draft, payDay: Number(e.target.value) })} /></Field>
            <Field label="Description"><input className={inputCls} value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={saveDraft} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90">Save</button>
            <button onClick={() => setDraft(null)} className="rounded-md border border-border bg-card px-3 py-1.5 text-xs hover:bg-secondary">Cancel</button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border bg-secondary/20 p-4">
        <div className="text-xs font-semibold text-muted-foreground">Professional tax slabs (preview)</div>
        <div className="mt-2 grid gap-2 text-[11px] sm:grid-cols-2 lg:grid-cols-3">
          {STATES.map((s) => (
            <div key={s} className="rounded-md border border-border bg-card p-2">
              <div className="font-medium">{s}</div>
              <div className="font-mono text-muted-foreground">
                {PT_SLABS[s].map((sl, i) => `≤${sl.upto === Infinity ? "∞" : inr(sl.upto)}: ${inr(sl.tax)}/mo`).join(" · ")}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Components
// ─────────────────────────────────────────────────────────────────────

function ComponentsTab() {
  const comps = useComponents();
  const [draft, setDraft] = useState<PayComponent | null>(null);

  const save = () => { if (!draft || !draft.name) return; PayrollAPI.upsertComponent(draft); setDraft(null); };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold">Earnings & deductions</h3>
          <p className="text-xs text-muted-foreground">Definitions are visible to the run engine. Statutory components (PF/ESI/PT/TDS) are computed from rules; values shown here describe the formula.</p>
        </div>
        <button onClick={() => setDraft({ id: `C-${Date.now().toString(36).toUpperCase()}`, code: "", name: "", kind: "earning", calc: "fixed", amount: 0, taxable: true, partOfCtc: true, order: comps.length + 1 })} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90"><Plus className="h-3.5 w-3.5" /> New component</button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-secondary/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Code</th>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Kind</th>
              <th className="px-3 py-2 font-medium">Calc</th>
              <th className="px-3 py-2 font-medium">Value / Formula</th>
              <th className="px-3 py-2 font-medium">Taxable</th>
              <th className="px-3 py-2 font-medium">In CTC</th>
              <th className="px-3 py-2 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {comps.map((c) => (
              <tr key={c.id} className="border-b border-border/60 last:border-0">
                <td className="px-3 py-2 font-mono text-xs">{c.code}</td>
                <td className="px-3 py-2">{c.name}{c.statutory && <span className="ml-1 rounded bg-ai/10 px-1 py-0.5 text-[9px] font-medium uppercase text-ai">statutory</span>}</td>
                <td className="px-3 py-2 text-xs capitalize">{c.kind}</td>
                <td className="px-3 py-2 text-xs">{c.calc}</td>
                <td className="px-3 py-2 font-mono text-xs">
                  {c.calc === "fixed" && inr(c.amount ?? 0)}
                  {(c.calc === "percent_basic" || c.calc === "percent_ctc") && `${c.percent ?? 0}% of ${c.calc === "percent_basic" ? "BASIC" : "CTC"}`}
                  {(c.calc === "formula" || c.calc === "slab") && c.formula}
                </td>
                <td className="px-3 py-2 text-xs">{c.taxable ? "Yes" : "No"}</td>
                <td className="px-3 py-2 text-xs">{c.partOfCtc ? "Yes" : "No"}</td>
                <td className="px-3 py-2 text-right">
                  <button onClick={() => setDraft({ ...c })} className="rounded-md bg-secondary px-2 py-1 text-xs hover:bg-muted">Edit</button>
                  {!c.statutory && <button onClick={() => { if (confirm("Delete?")) PayrollAPI.deleteComponent(c.id); }} className="ml-1 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-xs text-destructive"><Trash2 className="h-3 w-3" /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {draft && (
        <div className="rounded-xl border border-ai/40 bg-ai/5 p-4">
          <div className="mb-2 text-sm font-semibold">{comps.find((c) => c.id === draft.id) ? "Edit component" : "New component"}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Code"><input className={inputCls} value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} /></Field>
            <Field label="Name"><input className={inputCls} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Kind">
              <select className={inputCls} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as PayComponent["kind"] })}>
                <option value="earning">Earning</option><option value="deduction">Deduction</option><option value="reimbursement">Reimbursement</option>
              </select>
            </Field>
            <Field label="Calc">
              <select className={inputCls} value={draft.calc} onChange={(e) => setDraft({ ...draft, calc: e.target.value as PayComponent["calc"] })}>
                <option value="fixed">Fixed</option>
                <option value="percent_basic">% of Basic</option>
                <option value="percent_ctc">% of CTC</option>
                <option value="formula">Formula</option>
                <option value="slab">Slab</option>
              </select>
            </Field>
            {draft.calc === "fixed" && <Field label="Amount (₹)"><input type="number" className={inputCls} value={draft.amount ?? 0} onChange={(e) => setDraft({ ...draft, amount: Number(e.target.value) })} /></Field>}
            {(draft.calc === "percent_basic" || draft.calc === "percent_ctc") && <Field label="Percent"><input type="number" step="0.1" className={inputCls} value={draft.percent ?? 0} onChange={(e) => setDraft({ ...draft, percent: Number(e.target.value) })} /></Field>}
            {(draft.calc === "formula" || draft.calc === "slab") && <Field label="Formula"><input className={inputCls} value={draft.formula ?? ""} onChange={(e) => setDraft({ ...draft, formula: e.target.value })} /></Field>}
            <Field label="Taxable"><select className={inputCls} value={String(draft.taxable)} onChange={(e) => setDraft({ ...draft, taxable: e.target.value === "true" })}><option value="true">Yes</option><option value="false">No</option></select></Field>
            <Field label="In CTC"><select className={inputCls} value={String(draft.partOfCtc)} onChange={(e) => setDraft({ ...draft, partOfCtc: e.target.value === "true" })}><option value="true">Yes</option><option value="false">No</option></select></Field>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={save} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">Save</button>
            <button onClick={() => setDraft(null)} className="rounded-md border border-border bg-card px-3 py-1.5 text-xs">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Employee master (extended)
// ─────────────────────────────────────────────────────────────────────

function MasterTab() {
  const employees = useAllEmployees();
  const extras = useExtras();
  const [empId, setEmpId] = useState<string>(employees[0]?.id ?? "");
  const emp = employees.find((e) => e.id === empId);
  const ex = extras[empId];

  if (!emp || !ex) return <EmptyState icon={Users} title="No employee selected" body="Pick an employee on the left." />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/20 p-2">
        <div className="px-2 text-xs text-muted-foreground">Bulk move employee master data in or out as CSV.</div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadCsv(`employee-master-${new Date().toISOString().slice(0, 10)}.csv`, exportEmployeeMasterCsv(extras))}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
          ><Download className="h-3.5 w-3.5" /> Export CSV</button>
          <button
            onClick={() => downloadCsv("employee-master-template.csv", employeeMasterTemplateCsv())}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
          ><Download className="h-3.5 w-3.5" /> Template</button>
          <button
            onClick={() => pickCsv((text) => reportToast("Employee master", importEmployeeMasterCsv(text)))}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
          ><FileSpreadsheet className="h-3.5 w-3.5" /> Import CSV</button>
        </div>
      </div>
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <aside className="rounded-xl border border-border bg-secondary/20 p-2">
        <div className="px-2 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Employees ({employees.length})</div>
        <ul className="max-h-[600px] space-y-0.5 overflow-y-auto">
          {employees.map((e) => (
            <li key={e.id}>
              <button onClick={() => setEmpId(e.id)} className={`w-full rounded-md px-2 py-1.5 text-left text-xs transition ${e.id === empId ? "bg-ai/10 text-ai" : "hover:bg-card"}`}>
                <div className="font-medium">{e.n}</div>
                <div className="text-[10px] text-muted-foreground">{e.id} · {e.dept}</div>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="space-y-5">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-display text-lg font-semibold">{emp.n}</div>
              <div className="text-xs text-muted-foreground">{emp.id} · {emp.role} · {emp.dept} · {emp.loc}</div>
              <div className="mt-1 text-xs">CTC: <span className="font-mono">{emp.ctc}</span> ({inr(parseCtcLpa(emp.ctc))})</div>
            </div>
            <div className="flex items-center gap-2">
              <label className="cursor-pointer rounded-md border border-border bg-card px-2 py-1 text-xs hover:bg-secondary">
                <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={(e) => e.target.files?.[0] && PayrollAPI.updateExtra(emp.id, { resumeName: e.target.files[0].name })} />
                Resume {ex.resumeName ? "✓" : ""}
              </label>
              <label className="cursor-pointer rounded-md border border-border bg-card px-2 py-1 text-xs hover:bg-secondary">
                <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  const r = new FileReader(); r.onload = () => PayrollAPI.updateExtra(emp.id, { photoUrl: r.result as string }); r.readAsDataURL(f);
                }} />
                Photo {ex.photoUrl ? "✓" : ""}
              </label>
            </div>
          </div>
        </div>

        <Card title="Personal & statutory">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Pay group"><select className={inputCls} value={ex.payGroupId ?? ""} onChange={(e) => PayrollAPI.updateExtra(emp.id, { payGroupId: e.target.value })}>{usePayGroupsList().map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
            <Field label="DOB"><input type="date" className={inputCls} value={ex.dob ?? ""} onChange={(e) => PayrollAPI.updateExtra(emp.id, { dob: e.target.value })} /></Field>
            <Field label="Gender"><select className={inputCls} value={ex.gender ?? "Male"} onChange={(e) => PayrollAPI.updateExtra(emp.id, { gender: e.target.value as any })}><option>Male</option><option>Female</option><option>Other</option></select></Field>
            <Field label="Marital"><select className={inputCls} value={ex.marital ?? "Single"} onChange={(e) => PayrollAPI.updateExtra(emp.id, { marital: e.target.value as any })}><option>Single</option><option>Married</option><option>Other</option></select></Field>
            <Field label="PAN"><input className={inputCls} value={ex.pan ?? ""} onChange={(e) => PayrollAPI.updateExtra(emp.id, { pan: e.target.value })} /></Field>
            <Field label="Aadhaar (masked)"><input className={inputCls} value={ex.aadhaar ?? ""} onChange={(e) => PayrollAPI.updateExtra(emp.id, { aadhaar: e.target.value })} /></Field>
            <Field label="PT state"><select className={inputCls} value={ex.ptState ?? "Karnataka"} onChange={(e) => PayrollAPI.updateExtra(emp.id, { ptState: e.target.value as IndianState })}>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="Tax regime"><select className={inputCls} value={ex.taxRegime ?? "new"} onChange={(e) => PayrollAPI.updateExtra(emp.id, { taxRegime: e.target.value as any })}><option value="new">New</option><option value="old">Old</option></select></Field>
            <Field label="Bank"><input className={inputCls} value={ex.bankName ?? ""} onChange={(e) => PayrollAPI.updateExtra(emp.id, { bankName: e.target.value })} /></Field>
            <Field label="Account #"><input className={inputCls} value={ex.bankAccount ?? ""} onChange={(e) => PayrollAPI.updateExtra(emp.id, { bankAccount: e.target.value })} /></Field>
            <Field label="IFSC"><input className={inputCls} value={ex.ifsc ?? ""} onChange={(e) => PayrollAPI.updateExtra(emp.id, { ifsc: e.target.value })} /></Field>
            <Field label="PF opt-in"><select className={inputCls} value={String(ex.pfOptIn ?? true)} onChange={(e) => PayrollAPI.updateExtra(emp.id, { pfOptIn: e.target.value === "true" })}><option value="true">Yes</option><option value="false">No</option></select></Field>
          </div>
        </Card>

        <Card title="Academic qualifications">
          <ListEditor
            items={ex.qualifications}
            onChange={(qualifications) => PayrollAPI.updateExtra(emp.id, { qualifications })}
            empty="No qualifications recorded."
            renderRow={(q, set) => (
              <>
                <input placeholder="Degree" className={inputCls} value={q.degree} onChange={(e) => set({ ...q, degree: e.target.value })} />
                <input placeholder="Institute" className={inputCls} value={q.institute} onChange={(e) => set({ ...q, institute: e.target.value })} />
                <input placeholder="Year" className={inputCls} value={q.year} onChange={(e) => set({ ...q, year: e.target.value })} />
                <input placeholder="Grade" className={inputCls} value={q.grade ?? ""} onChange={(e) => set({ ...q, grade: e.target.value })} />
              </>
            )}
            blank={() => ({ id: `q-${Date.now()}`, degree: "", institute: "", year: "", grade: "" })}
          />
        </Card>

        <Card title="Training & certifications">
          <ListEditor
            items={ex.trainings}
            onChange={(trainings) => PayrollAPI.updateExtra(emp.id, { trainings })}
            empty="No training records."
            renderRow={(t, set) => (
              <>
                <input placeholder="Title" className={inputCls} value={t.title} onChange={(e) => set({ ...t, title: e.target.value })} />
                <input placeholder="Provider" className={inputCls} value={t.provider} onChange={(e) => set({ ...t, provider: e.target.value })} />
                <input type="date" className={inputCls} value={t.date} onChange={(e) => set({ ...t, date: e.target.value })} />
                <input placeholder="Cert #" className={inputCls} value={t.cert ?? ""} onChange={(e) => set({ ...t, cert: e.target.value })} />
              </>
            )}
            blank={(): Training => ({ id: `t-${Date.now()}`, title: "", provider: "", date: "", cert: "" })}
          />
        </Card>

        <Card title="Languages known">
          <ListEditor
            items={ex.languages}
            onChange={(languages) => PayrollAPI.updateExtra(emp.id, { languages })}
            empty="No languages recorded."
            renderRow={(l, set) => (
              <>
                <input placeholder="Language" className={inputCls} value={l.language} onChange={(e) => set({ ...l, language: e.target.value })} />
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={l.read} onChange={(e) => set({ ...l, read: e.target.checked })} /> Read</label>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={l.write} onChange={(e) => set({ ...l, write: e.target.checked })} /> Write</label>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={l.speak} onChange={(e) => set({ ...l, speak: e.target.checked })} /> Speak</label>
              </>
            )}
            blank={() => ({ id: `l-${Date.now()}`, language: "", read: true, write: true, speak: true })}
          />
        </Card>

        <Card title="Previous employment">
          <ListEditor
            items={ex.prevEmployment}
            onChange={(prevEmployment) => PayrollAPI.updateExtra(emp.id, { prevEmployment })}
            empty="No previous employment."
            renderRow={(p, set) => (
              <>
                <input placeholder="Company" className={inputCls} value={p.company} onChange={(e) => set({ ...p, company: e.target.value })} />
                <input placeholder="Role" className={inputCls} value={p.role} onChange={(e) => set({ ...p, role: e.target.value })} />
                <input type="month" className={inputCls} value={p.from} onChange={(e) => set({ ...p, from: e.target.value })} />
                <input type="month" className={inputCls} value={p.to} onChange={(e) => set({ ...p, to: e.target.value })} />
                <input placeholder="Last CTC" className={inputCls} value={p.lastCtc ?? ""} onChange={(e) => set({ ...p, lastCtc: e.target.value })} />
              </>
            )}
            blank={(): PrevJob => ({ id: `p-${Date.now()}`, company: "", role: "", from: "", to: "", lastCtc: "" })}
          />
        </Card>

        <Card title="Family & dependents">
          <ListEditor
            items={ex.family}
            onChange={(family) => PayrollAPI.updateExtra(emp.id, { family })}
            empty="No family members recorded."
            renderRow={(f, set) => (
              <>
                <input placeholder="Name" className={inputCls} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
                <input placeholder="Relation" className={inputCls} value={f.relation} onChange={(e) => set({ ...f, relation: e.target.value })} />
                <input type="date" className={inputCls} value={f.dob ?? ""} onChange={(e) => set({ ...f, dob: e.target.value })} />
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.dependent} onChange={(e) => set({ ...f, dependent: e.target.checked })} /> Dependent</label>
              </>
            )}
            blank={(): FamilyMember => ({ id: `f-${Date.now()}`, name: "", relation: "", dob: "", dependent: false })}
          />
        </Card>

        <Card title="Emergency contacts">
          <ListEditor
            items={ex.emergency}
            onChange={(emergency) => PayrollAPI.updateExtra(emp.id, { emergency })}
            empty="No emergency contacts."
            renderRow={(c, set) => (
              <>
                <input placeholder="Name" className={inputCls} value={c.name} onChange={(e) => set({ ...c, name: e.target.value })} />
                <input placeholder="Relation" className={inputCls} value={c.relation} onChange={(e) => set({ ...c, relation: e.target.value })} />
                <input placeholder="Phone" className={inputCls} value={c.phone} onChange={(e) => set({ ...c, phone: e.target.value })} />
              </>
            )}
            blank={() => ({ id: `e-${Date.now()}`, name: "", relation: "", phone: "" })}
          />
        </Card>

        <Card title="Nominees (PF / Gratuity / Insurance)">
          <ListEditor
            items={ex.nominees}
            onChange={(nominees) => PayrollAPI.updateExtra(emp.id, { nominees })}
            empty="No nominees added."
            renderRow={(n, set) => (
              <>
                <input placeholder="Name" className={inputCls} value={n.name} onChange={(e) => set({ ...n, name: e.target.value })} />
                <input placeholder="Relation" className={inputCls} value={n.relation} onChange={(e) => set({ ...n, relation: e.target.value })} />
                <input type="number" placeholder="Share %" className={inputCls} value={n.share} onChange={(e) => set({ ...n, share: Number(e.target.value) })} />
                <select className={inputCls} value={n.scheme} onChange={(e) => set({ ...n, scheme: e.target.value as any })}><option>PF</option><option>Gratuity</option><option>Insurance</option></select>
              </>
            )}
            blank={(): Nominee => ({ id: `n-${Date.now()}`, name: "", relation: "", share: 100, scheme: "PF" })}
          />
        </Card>
      </div>
    </div>
    </div>
  );
}

function usePayGroupsList() { return usePayGroups(); }

// Generic list editor
function ListEditor<T extends { id: string }>({ items, onChange, renderRow, blank, empty }: {
  items: T[];
  onChange: (next: T[]) => void;
  renderRow: (item: T, set: (next: T) => void) => React.ReactNode;
  blank: () => T;
  empty: string;
}) {
  return (
    <div className="space-y-2">
      {items.length === 0 && <div className="text-xs text-muted-foreground">{empty}</div>}
      {items.map((it, idx) => (
        <div key={it.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-secondary/20 p-2">
          {renderRow(it, (next) => onChange(items.map((x, i) => i === idx ? next : x)))}
          <button className="ml-auto rounded-md border border-destructive/30 bg-destructive/10 p-1 text-destructive hover:bg-destructive/20" onClick={() => onChange(items.filter((_, i) => i !== idx))}><Trash2 className="h-3 w-3" /></button>
        </div>
      ))}
      <button onClick={() => onChange([...items, blank()])} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs hover:bg-secondary"><Plus className="h-3 w-3" /> Add</button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Run
// ─────────────────────────────────────────────────────────────────────

function thisCycle() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function RunTab() {
  const groups = usePayGroups();
  const employees = useAllEmployees();
  const extras = useExtras();
  const inputs = useMonthlyInputs();
  const runs = useRuns();

  const [cycle, setCycle] = useState<string>(thisCycle());
  const [groupId, setGroupId] = useState<string>(groups[0]?.id ?? "");
  const [workingDays, setWorkingDays] = useState<number>(30);

  const groupEmps = useMemo(() => employees.filter((e) => extras[e.id]?.payGroupId === groupId), [employees, extras, groupId]);
  const existing = runs.find((r) => r.cycle === cycle && r.payGroupId === groupId);

  const preview = useMemo(() => {
    if (!groupId) return null;
    try { return runPayroll({ cycle, payGroupId: groupId, workingDays }); } catch { return null; }
  }, [cycle, groupId, workingDays, inputs, extras]);

  const setLop = (empId: string, days: number) => {
    const cur = inputs.find((i) => i.cycle === cycle && i.empId === empId);
    PayrollAPI.upsertInput({ cycle, empId, lopDays: days, overtimeHours: cur?.overtimeHours ?? 0, oneTime: cur?.oneTime ?? [], arrears: cur?.arrears ?? 0 });
  };
  const setArrear = (empId: string, n: number) => {
    const cur = inputs.find((i) => i.cycle === cycle && i.empId === empId);
    PayrollAPI.upsertInput({ cycle, empId, lopDays: cur?.lopDays ?? 0, overtimeHours: cur?.overtimeHours ?? 0, oneTime: cur?.oneTime ?? [], arrears: n });
  };

  const lock = (status: "locked" | "disbursed") => {
    if (!preview) return;
    PayrollAPI.saveRun({ ...preview, status });
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Cycle"><input type="month" className={inputCls} value={cycle} onChange={(e) => setCycle(e.target.value)} /></Field>
        <Field label="Pay group"><select className={inputCls} value={groupId} onChange={(e) => setGroupId(e.target.value)}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
        <Field label="Working days"><input type="number" min={1} max={31} className={inputCls} value={workingDays} onChange={(e) => setWorkingDays(Number(e.target.value))} /></Field>
        <Field label="Headcount"><div className={`${inputCls} flex items-center`}>{groupEmps.length}</div></Field>
        <Field label="Status"><div className={`${inputCls} flex items-center`}>{existing ? <StatusBadge status={existing.status} /> : <span className="text-xs text-muted-foreground">Draft preview</span>}</div></Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/20 p-2">
        <div className="px-2 text-xs text-muted-foreground">Monthly inputs (LOP, arrears, one-time) for {cycle}.</div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadCsv(`monthly-inputs-${cycle}.csv`, exportMonthlyInputsCsv(inputs, cycle))}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
          ><Download className="h-3.5 w-3.5" /> Export cycle CSV</button>
          <button
            onClick={() => downloadCsv(`monthly-inputs-all.csv`, exportMonthlyInputsCsv(inputs))}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
          ><Download className="h-3.5 w-3.5" /> Export all</button>
          <button
            onClick={() => downloadCsv("monthly-inputs-template.csv", monthlyInputsTemplateCsv(cycle))}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
          ><Download className="h-3.5 w-3.5" /> Template</button>
          <button
            onClick={() => pickCsv((text) => reportToast("Monthly inputs", importMonthlyInputsCsv(text)))}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
          ><FileSpreadsheet className="h-3.5 w-3.5" /> Import CSV</button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-secondary/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Employee</th>
              <th className="px-3 py-2 font-medium">CTC</th>
              <th className="px-3 py-2 font-medium">LOP</th>
              <th className="px-3 py-2 font-medium">Arrears</th>
              <th className="px-3 py-2 font-medium">Gross</th>
              <th className="px-3 py-2 font-medium">PF</th>
              <th className="px-3 py-2 font-medium">ESI</th>
              <th className="px-3 py-2 font-medium">PT</th>
              <th className="px-3 py-2 font-medium">TDS</th>
              <th className="px-3 py-2 font-medium">Net</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {groupEmps.map((e) => {
              const slip = preview?.payslips.find((p) => p.empId === e.id);
              const inp = inputs.find((i) => i.cycle === cycle && i.empId === e.id);
              return (
                <tr key={e.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30">
                  <td className="px-3 py-2 font-sans"><div className="font-medium">{e.n}</div><div className="text-[10px] text-muted-foreground">{e.id}</div></td>
                  <td className="px-3 py-2 text-xs">{e.ctc}</td>
                  <td className="px-3 py-2"><input type="number" min={0} max={workingDays} className="h-7 w-14 rounded border border-border bg-card px-1 text-right text-xs" value={inp?.lopDays ?? 0} onChange={(ev) => setLop(e.id, Number(ev.target.value))} /></td>
                  <td className="px-3 py-2"><input type="number" min={0} className="h-7 w-20 rounded border border-border bg-card px-1 text-right text-xs" value={inp?.arrears ?? 0} onChange={(ev) => setArrear(e.id, Number(ev.target.value))} /></td>
                  <td className="px-3 py-2">{slip ? inr(slip.gross) : "—"}</td>
                  <td className="px-3 py-2">{slip ? inr(slip.pfEE) : "—"}</td>
                  <td className="px-3 py-2">{slip ? inr(slip.esiEE) : "—"}</td>
                  <td className="px-3 py-2">{slip ? inr(slip.pt) : "—"}</td>
                  <td className="px-3 py-2">{slip ? inr(slip.tds) : "—"}</td>
                  <td className="px-3 py-2 font-semibold">{slip ? inr(slip.net) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
          {preview && (
            <tfoot>
              <tr className="bg-secondary/40 font-mono text-sm font-semibold tabular-nums">
                <td className="px-3 py-2 font-sans">Totals</td>
                <td colSpan={3}></td>
                <td className="px-3 py-2">{inr(preview.totals.gross)}</td>
                <td className="px-3 py-2">{inr(preview.totals.pf)}</td>
                <td className="px-3 py-2">{inr(preview.totals.esi)}</td>
                <td className="px-3 py-2">{inr(preview.totals.pt)}</td>
                <td className="px-3 py-2">{inr(preview.totals.tds)}</td>
                <td className="px-3 py-2">{inr(preview.totals.net)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => lock("locked")} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-ai/40 bg-ai/10 px-3 text-sm font-medium text-ai hover:bg-ai/20"><Lock className="h-4 w-4" /> Lock cycle</button>
        <button onClick={() => lock("disbursed")} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-success px-3 text-sm font-medium text-success-foreground hover:opacity-90"><Banknote className="h-4 w-4" /> Mark disbursed</button>
      </div>

      <div className="rounded-xl border border-border bg-secondary/20 p-4 text-xs text-muted-foreground">
        <div className="mb-1 font-semibold text-foreground">Computation rules in force</div>
        <ul className="list-inside list-disc space-y-0.5">
          <li>Basic = 50% of monthly CTC · HRA = 40% of Basic · Conveyance = ₹1,600 (prorated for LOP)</li>
          <li>PF (employee + employer) = 12% of Basic, capped at ₹15,000 wage ceiling. Online ECR-ready.</li>
          <li>ESI applies when monthly gross ≤ ₹21,000 — employee 0.75%, employer 3.25%.</li>
          <li>Professional tax pulled from each employee's state slab.</li>
          <li>TDS = annualised tax on projected income, monthly 1/12 share. Old/new regime per employee.</li>
        </ul>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Payslip
// ─────────────────────────────────────────────────────────────────────

function PayslipTab() {
  const runs = useRuns();
  const employees = useAllEmployees();
  const groups = usePayGroups();
  const extras = useExtras();
  const [runId, setRunId] = useState<string>(runs[runs.length - 1]?.id ?? "");
  const run = runs.find((r) => r.id === runId);
  const [empId, setEmpId] = useState<string>(run?.payslips[0]?.empId ?? "");
  const slip = run?.payslips.find((p) => p.empId === empId);
  const emp = employees.find((e) => e.id === empId);
  const group = groups.find((g) => g.id === run?.payGroupId);

  if (runs.length === 0) return <EmptyState icon={FileText} title="No runs yet" body="Lock a payroll cycle first to generate payslips." />;

  const ctx = slip ? { slip, group, extra: extras[slip.empId], employee: emp } : null;

  const downloadAll = () => {
    if (!run) return;
    let merged: ReturnType<typeof buildPayslipPdf> | undefined;
    for (const p of run.payslips) {
      const e = employees.find((x) => x.id === p.empId);
      merged = buildPayslipPdf({ slip: p, group, extra: extras[p.empId], employee: e }, merged);
    }
    merged?.save(`payslips-${run.cycle}-${run.payGroupId}.pdf`);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Run">
          <select className={inputCls} value={runId} onChange={(e) => { setRunId(e.target.value); const r = runs.find((x) => x.id === e.target.value); setEmpId(r?.payslips[0]?.empId ?? ""); }}>
            {runs.map((r) => <option key={r.id} value={r.id}>{r.cycle} · {groups.find((g) => g.id === r.payGroupId)?.name ?? r.payGroupId}</option>)}
          </select>
        </Field>
        <Field label="Employee">
          <select className={inputCls} value={empId} onChange={(e) => setEmpId(e.target.value)}>
            {run?.payslips.map((p) => <option key={p.empId} value={p.empId}>{p.empName} ({p.empId})</option>)}
          </select>
        </Field>
        <Field label="Actions">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => ctx && openPayslipPdf(ctx)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-border bg-card text-xs hover:bg-secondary" disabled={!ctx}><Printer className="h-4 w-4" /> Preview / Print PDF</button>
            <button onClick={() => ctx && downloadPayslipPdf(ctx)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-primary text-xs text-primary-foreground hover:opacity-90" disabled={!ctx}><Download className="h-4 w-4" /> Download PDF</button>
            <button onClick={() => slip && emp?.email && (window.location.href = `mailto:${emp.email}?subject=${encodeURIComponent(`Payslip ${slip.cycle}`)}&body=${encodeURIComponent(buildPayslipText(slip))}`)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-ai/40 bg-ai/10 text-xs text-ai hover:bg-ai/20" disabled={!emp?.email}><Mail className="h-4 w-4" /> Email</button>
            <button onClick={downloadAll} className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-secondary text-xs hover:bg-secondary/70"><FileSpreadsheet className="h-4 w-4" /> Download all PDFs ({run?.payslips.length ?? 0})</button>
          </div>
        </Field>
      </div>

      {slip && emp && (
        <div className="rounded-xl border border-border bg-card p-6 print:border-0 print:p-0">
          <div className="flex items-start justify-between border-b border-border pb-4">
            <div>
              <div className="font-display text-xl font-semibold">OnCloud HCM Pvt. Ltd.</div>
              <div className="text-xs text-muted-foreground">Payslip · {slip.cycle} · {group?.name}</div>
            </div>
            <div className="text-right text-xs">
              <div className="font-medium">{slip.empName}</div>
              <div className="text-muted-foreground">{slip.empId} · {emp.dept}</div>
              <div className="text-muted-foreground">Paid {slip.paidDays}/{slip.workingDays} days</div>
            </div>
          </div>

          <div className="mt-4 grid gap-6 sm:grid-cols-2">
            <div>
              <div className="text-xs font-semibold uppercase text-muted-foreground">Earnings</div>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {slip.lines.filter((l) => l.kind === "earning").map((l, i) => (
                    <tr key={i} className="border-b border-border/40">
                      <td className="py-1.5">{l.name}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{inr(l.amount)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold"><td className="py-2">Gross</td><td className="py-2 text-right font-mono tabular-nums">{inr(slip.gross)}</td></tr>
                </tbody>
              </table>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase text-muted-foreground">Deductions</div>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {slip.lines.filter((l) => l.kind === "deduction").map((l, i) => (
                    <tr key={i} className="border-b border-border/40">
                      <td className="py-1.5">{l.name}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{inr(l.amount)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold"><td className="py-2">Total deductions</td><td className="py-2 text-right font-mono tabular-nums">{inr(slip.totalDeductions)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-6 rounded-lg bg-secondary/40 p-4">
            <div className="flex items-center justify-between text-lg font-semibold">
              <span>Net pay</span>
              <span className="font-mono tabular-nums">{inr(slip.net)}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4">
              <div>Employer PF: <span className="font-mono">{inr(slip.pfER)}</span></div>
              <div>Employer ESI: <span className="font-mono">{inr(slip.esiER)}</span></div>
              <div>Gratuity accrual: <span className="font-mono">{inr(slip.gratuityAccrual)}</span></div>
              <div>YTD TDS: <span className="font-mono">{inr(slip.ytdTds)}</span></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function buildPayslipText(slip: Payslip): string {
  const lines = [
    `Payslip — ${slip.cycle}`, `Employee: ${slip.empName} (${slip.empId})`,
    `Paid days: ${slip.paidDays}/${slip.workingDays}`, ``,
    `Earnings:`,
    ...slip.lines.filter((l) => l.kind === "earning").map((l) => `  ${l.name}: ${inr(l.amount)}`),
    `Gross: ${inr(slip.gross)}`, ``,
    `Deductions:`,
    ...slip.lines.filter((l) => l.kind === "deduction").map((l) => `  ${l.name}: ${inr(l.amount)}`),
    `Total deductions: ${inr(slip.totalDeductions)}`, ``,
    `Net pay: ${inr(slip.net)}`,
  ];
  return lines.join("\n");
}

function downloadPayslip(slip: Payslip, _email?: string) {
  const blob = new Blob([buildPayslipText(slip)], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `payslip-${slip.empId}-${slip.cycle}.txt`;
  a.click(); URL.revokeObjectURL(url);
}

// ─────────────────────────────────────────────────────────────────────
// Loans & advances + final settlement
// ─────────────────────────────────────────────────────────────────────

function LoansTab() {
  const loans = useLoans();
  const employees = useAllEmployees();
  const [draft, setDraft] = useState<Loan | null>(null);

  const save = () => { if (!draft || !draft.empId) return; PayrollAPI.addLoan(draft); setDraft(null); };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold">Loans & advances</h3>
          <p className="text-xs text-muted-foreground">EMI auto-deducted on every locked cycle. Closes when remaining = 0.</p>
        </div>
        <button onClick={() => setDraft({ id: `L-${Date.now().toString(36).toUpperCase()}`, empId: employees[0]?.id ?? "", kind: "Salary advance", principal: 0, emi: 0, startCycle: thisCycle(), remaining: 0, status: "active" })} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground"><Plus className="h-3.5 w-3.5" /> New loan</button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-secondary/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Employee</th>
              <th className="px-3 py-2 font-medium">Kind</th>
              <th className="px-3 py-2 font-medium">Principal</th>
              <th className="px-3 py-2 font-medium">EMI</th>
              <th className="px-3 py-2 font-medium">Remaining</th>
              <th className="px-3 py-2 font-medium">Start</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {loans.map((l) => {
              const emp = employees.find((e) => e.id === l.empId);
              return (
                <tr key={l.id} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-2 font-sans">{emp?.n ?? l.empId}<div className="text-[10px] text-muted-foreground">{l.empId}</div></td>
                  <td className="px-3 py-2 font-sans text-xs">{l.kind}</td>
                  <td className="px-3 py-2">{inr(l.principal)}</td>
                  <td className="px-3 py-2">{inr(l.emi)}</td>
                  <td className="px-3 py-2">{inr(l.remaining)}</td>
                  <td className="px-3 py-2 text-xs">{l.startCycle}</td>
                  <td className="px-3 py-2 text-xs"><span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${l.status === "active" ? "bg-ai/10 text-ai" : "bg-muted text-muted-foreground"}`}>{l.status}</span></td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => PayrollAPI.updateLoan(l.id, { status: l.status === "active" ? "closed" : "active" })} className="rounded-md bg-secondary px-2 py-1 text-xs">{l.status === "active" ? "Close" : "Reopen"}</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {draft && (
        <div className="rounded-xl border border-ai/40 bg-ai/5 p-4">
          <div className="mb-2 text-sm font-semibold">New loan</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Employee"><select className={inputCls} value={draft.empId} onChange={(e) => setDraft({ ...draft, empId: e.target.value })}>{employees.map((e) => <option key={e.id} value={e.id}>{e.n}</option>)}</select></Field>
            <Field label="Kind"><select className={inputCls} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Loan["kind"] })}><option>Salary advance</option><option>Personal loan</option><option>Festival advance</option></select></Field>
            <Field label="Principal"><input type="number" className={inputCls} value={draft.principal} onChange={(e) => setDraft({ ...draft, principal: Number(e.target.value), remaining: Number(e.target.value) })} /></Field>
            <Field label="EMI"><input type="number" className={inputCls} value={draft.emi} onChange={(e) => setDraft({ ...draft, emi: Number(e.target.value) })} /></Field>
            <Field label="Start cycle"><input type="month" className={inputCls} value={draft.startCycle} onChange={(e) => setDraft({ ...draft, startCycle: e.target.value })} /></Field>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={save} className="rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground">Save</button>
            <button onClick={() => setDraft(null)} className="rounded-md border border-border bg-card px-3 py-1.5 text-xs">Cancel</button>
          </div>
        </div>
      )}

      <FinalSettlement />
    </div>
  );
}

function FinalSettlement() {
  const employees = useAllEmployees();
  const extras = useExtras();
  const [empId, setEmpId] = useState(employees[0]?.id ?? "");
  const [lwd, setLwd] = useState(thisCycle() + "-30");
  const [leaveBal, setLeaveBal] = useState(18);
  const emp = employees.find((e) => e.id === empId);
  const ex = extras[empId];
  if (!emp || !ex) return null;

  const annualCtc = parseCtcLpa(emp.ctc);
  const monthly = annualCtc / 12;
  const basic = monthly * 0.5;
  const joinedYear = parseInt((emp.joined ?? "2020").split(" ").slice(-1)[0], 10);
  const years = Math.max(0, new Date().getFullYear() - joinedYear);
  const gratuity = years >= 5 ? Math.round(basic * (15 / 26) * years) : 0;
  const leaveEnc = Math.round((basic / 30) * leaveBal);
  const noticeShortfall = 0;
  const finalGross = Math.round(monthly + gratuity + leaveEnc - noticeShortfall);

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center gap-2">
        <Briefcase className="h-4 w-4 text-ai" />
        <h4 className="font-display text-sm font-semibold">Final settlement (F&F)</h4>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Employee"><select className={inputCls} value={empId} onChange={(e) => setEmpId(e.target.value)}>{employees.map((e) => <option key={e.id} value={e.id}>{e.n}</option>)}</select></Field>
        <Field label="Last working day"><input type="date" className={inputCls} value={lwd} onChange={(e) => setLwd(e.target.value)} /></Field>
        <Field label="Leave balance (days)"><input type="number" className={inputCls} value={leaveBal} onChange={(e) => setLeaveBal(Number(e.target.value))} /></Field>
        <Field label="Tenure"><div className={`${inputCls} flex items-center text-xs`}>{years} years</div></Field>
      </div>
      <div className="mt-3 grid gap-2 rounded-lg bg-secondary/30 p-3 text-sm sm:grid-cols-4">
        <div>Final month: <span className="font-mono tabular-nums">{inr(monthly)}</span></div>
        <div>Gratuity: <span className="font-mono tabular-nums">{inr(gratuity)}</span> {years < 5 && <span className="text-xs text-warning-foreground">(min 5 yrs)</span>}</div>
        <div>Leave encashment: <span className="font-mono tabular-nums">{inr(leaveEnc)}</span></div>
        <div className="font-semibold">F&F payable: <span className="font-mono tabular-nums">{inr(finalGross)}</span></div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Reports / Form 16
// ─────────────────────────────────────────────────────────────────────

function ReportsTab() {
  const employees = useAllEmployees();
  const runs = useRuns();
  const [fy, setFy] = useState("2025-26");
  const [empId, setEmpId] = useState(employees[0]?.id ?? "");
  const f16 = useMemo(() => buildForm16(empId, fy), [empId, fy]);

  const downloadAnnual = () => {
    const tsv = exportAnnualReturn(fy);
    const blob = new Blob([tsv], { type: "text/tab-separated-values" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `annual-return-${fy}.tsv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Financial year"><select className={inputCls} value={fy} onChange={(e) => setFy(e.target.value)}><option>2024-25</option><option>2025-26</option><option>2026-27</option></select></Field>
        <Field label="Employee (Form 16)"><select className={inputCls} value={empId} onChange={(e) => setEmpId(e.target.value)}>{employees.map((e) => <option key={e.id} value={e.id}>{e.n}</option>)}</select></Field>
        <Field label="Annual return">
          <button onClick={downloadAnnual} className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-primary text-xs text-primary-foreground hover:opacity-90"><FileSpreadsheet className="h-4 w-4" /> Download Excel (.tsv)</button>
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/20 p-2">
        <div className="px-2 text-xs text-muted-foreground">Export payroll runs as CSV (one row per employee per cycle).</div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadCsv("payroll-runs-template.csv", payrollRunsTemplateCsv())}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
          ><Download className="h-3.5 w-3.5" /> Template</button>
          <button
            onClick={() => downloadCsv(`payroll-runs-all.csv`, exportAllRunsCsv(runs))}
            disabled={runs.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary disabled:opacity-50"
          ><Download className="h-3.5 w-3.5" /> Export all runs CSV</button>
          {runs.length > 0 && (
            <button
              onClick={() => { const r = runs[runs.length - 1]; downloadCsv(`payroll-${r.cycle}-${r.payGroupId}.csv`, exportRunCsv(r)); }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"
            ><Download className="h-3.5 w-3.5" /> Export latest run</button>
          )}
        </div>
      </div>

      <Card title={`Form 16 · ${fy}`}>
        {!f16 ? (
          <EmptyState icon={FileText} title="No payroll data for this employee/FY" body="Run a few cycles in this FY to populate Form 16." />
        ) : (
          <div className="space-y-3">
            <div className="grid gap-2 rounded-lg border border-border bg-secondary/20 p-3 text-sm sm:grid-cols-3">
              <div>Employee: <span className="font-medium">{f16.empName}</span></div>
              <div>PAN: <span className="font-mono">{f16.pan}</span></div>
              <div>FY: <span className="font-mono">{fy}</span></div>
            </div>
            <div className="grid gap-2 rounded-lg bg-card p-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <KV label="Gross salary" v={inr(f16.grossSalary)} />
              <KV label="Standard deduction" v={inr(f16.standardDeduction)} />
              <KV label="Taxable income" v={inr(f16.taxableIncome)} />
              <KV label="Tax payable" v={inr(f16.taxPayable)} />
              <KV label="TDS deducted" v={inr(f16.tdsDeducted)} />
              <KV label="Balance" v={inr(f16.balance)} accent={f16.balance >= 0 ? "success" : "warning"} />
            </div>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="bg-secondary/30 text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                  <tr><th className="px-3 py-2 font-medium">Cycle</th><th className="px-3 py-2 font-medium">Gross</th><th className="px-3 py-2 font-medium">TDS</th></tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {f16.monthly.map((m) => <tr key={m.cycle} className="border-t border-border/60"><td className="px-3 py-1.5 font-sans">{m.cycle}</td><td className="px-3 py-1.5">{inr(m.gross)}</td><td className="px-3 py-1.5">{inr(m.tds)}</td></tr>)}
                </tbody>
              </table>
            </div>
            <button onClick={() => window.print()} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs hover:bg-secondary"><Printer className="h-4 w-4" /> Print Form 16</button>
          </div>
        )}
      </Card>

      <Card title="Statutory returns (auto-generated)">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { name: "PF ECR v2.0", auth: "EPFO", fmt: "TXT (#~# delim)", ok: true },
            { name: "ESI MC", auth: "ESIC", fmt: "Excel bulk upload", ok: true },
            { name: "PT Form III", auth: "State Commercial Tax", fmt: "Per state", ok: true },
            { name: "TDS 24Q", auth: "Income Tax Dept", fmt: "FVU file", ok: true },
            { name: "Form 16 Part B", auth: "Income Tax Dept", fmt: "PDF batch", ok: true },
            { name: "Annual return Excel", auth: "Shram Suvidha", fmt: "Consolidated", ok: false },
          ].map((r) => (
            <div key={r.name} className="rounded-xl border border-border p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-muted-foreground">{r.auth} · {r.fmt}</div>
                </div>
                {r.ok
                  ? <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success-foreground"><FileCheck2 className="h-3 w-3" /> Ready</span>
                  : <span className="inline-flex items-center gap-1 rounded-full bg-warning/20 px-2 py-0.5 text-[11px] font-medium text-warning-foreground"><AlertTriangle className="h-3 w-3" /> Pending data</span>}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function KV({ label, v, accent }: { label: string; v: string; accent?: "success" | "warning" }) {
  const cls = accent === "success" ? "text-success-foreground" : accent === "warning" ? "text-warning-foreground" : "";
  return (
    <div className="rounded-md border border-border p-2">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`font-mono tabular-nums text-sm font-semibold ${cls}`}>{v}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────
// Shared UI helpers
// ─────────────────────────────────────────────────────────────────────

const inputCls = "h-9 w-full rounded-md border border-border bg-card px-2 text-sm outline-none focus:border-ai/50";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h4 className="mb-3 font-display text-sm font-semibold">{title}</h4>
      {children}
    </div>
  );
}
