import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { ShieldCheck, FileText, Lock, AlertTriangle, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/compliance")({
  head: () => ({ meta: [{ title: "Compliance · OnCloud HCM" }, { name: "description", content: "2025 Labour Codes & DPDP Act readiness." }] }),
  component: Comp,
});

const codes = [
  { name: "Code on Wages 2019", status: "Compliant", note: "50% wage rule active across 248 records.", ok: true },
  { name: "Code on Social Security 2020", status: "Compliant", note: "PF, ESI, gratuity automated. ECR v2.0 validated.", ok: true },
  { name: "OSH Code 2020", status: "Compliant", note: "48-hr cap enforced. Night-shift consent tracked.", ok: true },
  { name: "Industrial Relations Code 2020", status: "Compliant", note: "Standing orders digitised. Fixed-term records segregated.", ok: true },
  { name: "DPDP Act 2023", status: "Action needed", note: "2 employees pending consent re-verification (6-month cycle).", ok: false },
  { name: "Income Tax Act 2025 · Form 130/138", status: "Compliant", note: "Dual regime calculator running. Form 138 ready for Q3.", ok: true },
];

const registers = [
  ["Muster Roll", "Attendance, OT, shift", "Updated 2m ago"],
  ["Wage Register", "Basic, DA, deductions, net pay", "Updated 27m ago"],
  ["Fines & Deductions", "Disciplinary deductions", "No entries this month"],
  ["Accident Register", "OSH workplace events", "Last entry 14 days ago"],
];

function Comp() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Inspector-cum-Facilitator ready"
        title="Compliance & Data Sovereignty"
        description="Digital registers synced with Shram Suvidha. 7-year retention with auto-anonymisation."
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-ai" />
            <h3 className="font-display text-lg font-semibold">2025 Labour Codes</h3>
          </div>
          <ul className="mt-4 space-y-2">
            {codes.map((c) => (
              <li key={c.name} className="flex items-start gap-3 rounded-xl border border-border p-4">
                <div className={`mt-0.5 grid h-8 w-8 place-items-center rounded-md ${c.ok ? "bg-success/15 text-success" : "bg-warning/20 text-warning-foreground"}`}>
                  {c.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{c.name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.ok ? "bg-success/15 text-success-foreground" : "bg-warning/20 text-warning-foreground"}`}>{c.status}</span>
                  </div>
                  <div className="text-sm text-muted-foreground">{c.note}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-ai" />
              <h3 className="font-display text-lg font-semibold">Data sovereignty</h3>
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              <Row k="Deployment" v="On-prem · AlmaLinux 10" />
              <Row k="Retention policy" v="7 years (Wages 3y · ESI 5y · IT 8y)" />
              <Row k="Audit trail" v="Tamper-proof · 1.2M events" />
              <Row k="Anonymisation queue" v="0 records" />
            </ul>
          </div>
          <div className="rounded-2xl border border-border bg-gradient-ai p-6 text-white shadow-glow">
            <div className="text-xs font-medium uppercase tracking-widest text-white/80">DPDP Act 2023</div>
            <h3 className="mt-1 font-display text-xl font-semibold">Consent re-verification due</h3>
            <p className="mt-1 text-sm text-white/85">2 employees haven't completed the 6-month OTP re-verification.</p>
            <button onClick={() => toast.success("OTP campaign queued for 2 employees")} className="mt-4 inline-flex h-9 items-center rounded-md bg-white px-3 text-sm font-semibold text-ai">Send OTP campaign</button>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-ai" />
            <h3 className="font-display text-lg font-semibold">Mandatory registers</h3>
          </div>
          <a href="https://shramsuvidha.gov.in/" target="_blank" rel="noreferrer" className="text-xs font-medium text-ai hover:underline">Open Shram Suvidha →</a>
        </div>
        <ul className="divide-y divide-border">
          {registers.map(([n, f, u]) => (
            <li key={n} className="flex items-center justify-between px-6 py-4 hover:bg-secondary/30">
              <div>
                <div className="font-medium">{n}</div>
                <div className="text-sm text-muted-foreground">{f}</div>
              </div>
              <div className="text-xs text-muted-foreground">{u}</div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <li className="flex items-center justify-between rounded-md bg-secondary/40 px-3 py-2">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium">{v}</span>
    </li>
  );
}
