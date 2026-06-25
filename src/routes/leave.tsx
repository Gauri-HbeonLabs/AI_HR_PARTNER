import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { CalendarDays, CheckCircle2, XCircle, Hourglass, Plane, Plus, Trash2, Save, Mail, Upload, RotateCcw, Clock, Briefcase, FileText, ShieldCheck, AlertTriangle, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import {
  useLeaveTypes, useLeaveRules, useRequests, useBalances, useEmailLog, usePunches,
  upsertLeaveType, deleteLeaveType, updateRule, setEntitlement,
  submitRequest, validateRequest, approve, reject, withdrawRequest, cancelApproved,
  importPunches, parseCsvPunches, clearPunches, reconcilePunch, approverChain, getTypeName, resetAllLeaveData,
  type LeaveType, type LeaveRule, type LeaveRequest, type RequestKind,
} from "@/lib/leaveStore";
import { useAllEmployees } from "@/lib/employees";
import { useCurrentActor } from "@/lib/currentActor";

export const Route = createFileRoute("/leave")({
  head: () => ({
    meta: [
      { title: "Leave Management · OnCloud HCM" },
      { name: "description", content: "Define leave types, rules, request leave / on-duty / permission, approve and integrate biometric attendance." },
    ],
  }),
  component: Leave,
});

function fmtDate(d: string) {
  if (!d) return "—";
  return new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "2-digit" });
}

function fmtTs(ts: number) {
  return new Date(ts).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function StatusPill({ s }: { s: LeaveRequest["status"] }) {
  const map: Record<LeaveRequest["status"], string> = {
    pending: "bg-warning/15 text-warning-foreground",
    approved: "bg-success/15 text-success-foreground",
    rejected: "bg-destructive/15 text-destructive",
    cancelled: "bg-secondary text-muted-foreground",
    withdrawn: "bg-secondary text-muted-foreground",
  };
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${map[s]}`}>{s}</span>;
}

function KindIcon({ k }: { k: RequestKind }) {
  if (k === "leave") return <Plane className="h-3.5 w-3.5" />;
  if (k === "on_duty") return <Briefcase className="h-3.5 w-3.5" />;
  return <Clock className="h-3.5 w-3.5" />;
}

function Leave() {
  const requests = useRequests();
  const types = useLeaveTypes();
  const emailLog = useEmailLog();
  const actor = useCurrentActor();

  const todayIso = new Date().toISOString().slice(0, 10);
  const onLeaveToday = requests.filter((r) => r.status === "approved" && r.kind === "leave" && r.from <= todayIso && r.to >= todayIso).length;
  const pending = requests.filter((r) => r.status === "pending").length;
  const monthStart = new Date(); monthStart.setDate(1);
  const approvedMtd = requests.filter((r) => r.status === "approved" && (r.decidedAt ?? 0) >= monthStart.getTime()).length;
  const rejectedMtd = requests.filter((r) => r.status === "rejected" && (r.decidedAt ?? 0) >= monthStart.getTime()).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`Acting as ${actor.name} · ${actor.role}`}
        title="Leave Management System"
        description="Definitions, rules, leave / on-duty / permission requests, approvals, biometric integration and HR notifications — all unified."
        actions={
          <button
            onClick={() => { if (confirm("Reset all leave data to seed?")) { resetAllLeaveData(); toast.success("Leave data reset"); } }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary/40"
          >
            <RotateCcw className="h-4 w-4" /> Reset demo
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="On leave today" value={`${onLeaveToday}`} icon={<CalendarDays className="h-5 w-5" />} accent="ai" />
        <StatCard label="Pending approvals" value={`${pending}`} icon={<Hourglass className="h-5 w-5" />} accent="warning" />
        <StatCard label="Approved (MTD)" value={`${approvedMtd}`} icon={<CheckCircle2 className="h-5 w-5" />} accent="success" />
        <StatCard label="Rejected (MTD)" value={`${rejectedMtd}`} icon={<XCircle className="h-5 w-5" />} />
      </div>

      <Tabs defaultValue="dashboard" className="w-full">
        <TabsList className="flex w-full flex-wrap gap-1 bg-secondary/40 p-1">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="apply">Apply</TabsTrigger>
          <TabsTrigger value="approvals">Approvals</TabsTrigger>
          <TabsTrigger value="balances">Balances</TabsTrigger>
          <TabsTrigger value="definitions">Definitions & Rules</TabsTrigger>
          <TabsTrigger value="biometric">Biometric</TabsTrigger>
          <TabsTrigger value="email">Email log</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="mt-5"><DashboardTab /></TabsContent>
        <TabsContent value="apply" className="mt-5"><ApplyTab types={types} /></TabsContent>
        <TabsContent value="approvals" className="mt-5"><ApprovalsTab /></TabsContent>
        <TabsContent value="balances" className="mt-5"><BalancesTab /></TabsContent>
        <TabsContent value="definitions" className="mt-5"><DefinitionsTab /></TabsContent>
        <TabsContent value="biometric" className="mt-5"><BiometricTab /></TabsContent>
        <TabsContent value="email" className="mt-5"><EmailLogTab log={emailLog} /></TabsContent>
      </Tabs>
    </div>
  );
}

// ============== Dashboard ==============

function DashboardTab() {
  const requests = useRequests();
  const recent = requests.slice(0, 8);

  const calendarRange = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(today); d.setDate(d.getDate() + i - 2);
      return d.toISOString().slice(0, 10);
    });
  }, []);

  const onDateMap = useMemo(() => {
    const map = new Map<string, LeaveRequest[]>();
    for (const r of requests) {
      if (r.status !== "approved" && r.status !== "pending") continue;
      for (const day of calendarRange) {
        if (day >= r.from && day <= r.to) {
          map.set(day, [...(map.get(day) ?? []), r]);
        }
      }
    }
    return map;
  }, [requests, calendarRange]);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-2">
        <h3 className="mb-3 font-display text-lg font-semibold">Team coverage — next 14 days</h3>
        <div className="grid grid-cols-7 gap-1.5">
          {calendarRange.map((d) => {
            const list = onDateMap.get(d) ?? [];
            const heat = Math.min(1, list.length / 4);
            return (
              <div key={d} className="rounded-lg border border-border p-2">
                <div className="text-[10px] font-mono text-muted-foreground">{d.slice(5)}</div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full bg-gradient-ai" style={{ width: `${heat * 100}%` }} />
                </div>
                <div className="mt-1 truncate text-[10px] text-muted-foreground">{list.length} away</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <h3 className="mb-3 font-display text-lg font-semibold">Recent activity</h3>
        <ul className="space-y-2">
          {recent.length === 0 && <li className="text-xs text-muted-foreground">No requests yet.</li>}
          {recent.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium"><KindIcon k={r.kind} />{r.employeeName}</span>
                <StatusPill s={r.status} />
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {getTypeName(r.typeCode)} · {fmtDate(r.from)} → {fmtDate(r.to)}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ============== Apply ==============

function ApplyTab({ types }: { types: LeaveType[] }) {
  const employees = useAllEmployees();
  const actor = useCurrentActor();
  // map current actor to an employee (by name fallback)
  const defaultEmpId = employees.find((e) => e.n === actor.name)?.id ?? employees[0]?.id ?? "";

  const [employeeId, setEmployeeId] = useState(defaultEmpId);
  const [kind, setKind] = useState<RequestKind>("leave");
  const [typeCode, setTypeCode] = useState<string>("EL");
  const [from, setFrom] = useState<string>(new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState<string>(new Date().toISOString().slice(0, 10));
  const [fromTime, setFromTime] = useState("14:00");
  const [toTime, setToTime] = useState("16:00");
  const [reason, setReason] = useState("");

  const employee = employees.find((e) => e.id === employeeId);
  const balances = useBalances(employeeId);

  const unitCount = kind === "permission"
    ? Math.max(0.25, Math.round(((toMinutes(toTime) - toMinutes(fromTime)) / 60) * 4) / 4)
    : Math.max(1, Math.round((new Date(to + "T00:00:00").getTime() - new Date(from + "T00:00:00").getTime()) / 86400000) + 1);

  const warnings = employeeId && reason ? validateRequest({
    employeeId, kind, typeCode: kind === "on_duty" ? "OD" : typeCode, from, to, unitCount,
  }) : [];

  function submit() {
    if (!employee) return;
    if (!reason.trim()) { toast.error("Please add a reason"); return; }
    if (new Date(to) < new Date(from)) { toast.error("End date is before start date"); return; }

    const req = submitRequest({
      employeeId: employee.id,
      employeeName: employee.n,
      kind,
      typeCode: kind === "on_duty" ? "OD" : typeCode,
      from, to,
      fromTime: kind === "permission" ? fromTime : undefined,
      toTime: kind === "permission" ? toTime : undefined,
      unitCount,
      reason: reason.trim(),
    });
    toast.success(`${kind === "on_duty" ? "On-duty" : kind === "permission" ? "Permission" : "Leave"} request submitted`, {
      description: `Approval routed to ${req.approvals.map((a) => a.approver).join(" → ")}; HR CC'd.`,
    });
    setReason("");
  }

  const chain = employee ? approverChain(employee.id) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-2">
        <h3 className="font-display text-lg font-semibold">New request</h3>
        <p className="text-xs text-muted-foreground">Apply for leave, declare on-duty travel, or request a short permission.</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Employee">
            <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={inputCls}>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.n} — {e.role}</option>)}
            </select>
          </Field>

          <Field label="Request type">
            <div className="flex gap-1 rounded-md border border-border bg-card p-1">
              {(["leave", "on_duty", "permission"] as RequestKind[]).map((k) => (
                <button
                  key={k}
                  onClick={() => setKind(k)}
                  className={`flex-1 rounded px-2 py-1.5 text-xs font-medium capitalize ${kind === k ? "bg-gradient-ai text-white shadow-glow" : "hover:bg-secondary/40"}`}
                >
                  {k === "on_duty" ? "On-duty" : k}
                </button>
              ))}
            </div>
          </Field>

          {kind !== "on_duty" && (
            <Field label={kind === "permission" ? "Permission type" : "Leave type"}>
              <select value={typeCode} onChange={(e) => setTypeCode(e.target.value)} className={inputCls}>
                {types.filter((t) => kind === "permission" ? t.unit === "hour" : t.unit === "day").map((t) => (
                  <option key={t.code} value={t.code}>{t.name} ({t.code})</option>
                ))}
              </select>
            </Field>
          )}

          <Field label="From date">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
          </Field>
          <Field label="To date">
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} />
          </Field>

          {kind === "permission" && (
            <>
              <Field label="From time">
                <input type="time" value={fromTime} onChange={(e) => setFromTime(e.target.value)} className={inputCls} />
              </Field>
              <Field label="To time">
                <input type="time" value={toTime} onChange={(e) => setToTime(e.target.value)} className={inputCls} />
              </Field>
            </>
          )}

          <Field label="Reason" full>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Briefly describe the reason for this request"
              className={inputCls + " resize-none"}
            />
          </Field>
        </div>

        {warnings.length > 0 && (
          <div className="mt-4 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-warning-foreground">
            <div className="mb-1 inline-flex items-center gap-1 font-semibold"><AlertTriangle className="h-3.5 w-3.5" /> Policy notices</div>
            <ul className="ml-4 list-disc space-y-0.5">
              {warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="font-mono text-xs tabular-nums text-muted-foreground">
            {kind === "permission" ? `${unitCount} hr(s)` : `${unitCount} day(s)`}
          </div>
          <button onClick={submit} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-4 text-sm font-medium text-white shadow-glow">
            <Plane className="h-4 w-4" /> Submit request
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="mb-2 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <ShieldCheck className="h-3 w-3" /> Approval routing
          </div>
          {chain ? (
            <ol className="space-y-1.5 text-sm">
              <li className="flex items-center gap-2">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-secondary font-mono text-[10px]">1</span>
                {chain.manager ?? <span className="text-muted-foreground">No direct manager</span>}
                <span className="text-[10px] text-muted-foreground">manager</span>
              </li>
              {kind === "leave" && unitCount > 5 && chain.skipLevel && (
                <li className="flex items-center gap-2">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-secondary font-mono text-[10px]">2</span>
                  {chain.skipLevel}
                  <span className="text-[10px] text-muted-foreground">skip-level (&gt;5 days)</span>
                </li>
              )}
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">CC:</span> {chain.hr}
                <span className="text-[10px] text-muted-foreground">HR</span>
              </li>
            </ol>
          ) : <p className="text-xs text-muted-foreground">Pick an employee.</p>}
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Available balance</div>
          <ul className="space-y-1.5 text-xs">
            {balances.filter((b) => b.entitlement > 0).map((b) => (
              <li key={b.typeCode} className="flex items-center justify-between gap-2">
                <span>{getTypeName(b.typeCode)}</span>
                <span className="font-mono tabular-nums">
                  <span className="text-foreground">{(b.entitlement - b.used).toFixed(1)}</span>
                  <span className="text-muted-foreground"> / {b.entitlement}</span>
                </span>
              </li>
            ))}
            {balances.every((b) => b.entitlement === 0) && (
              <li className="text-muted-foreground">No entitlements set. Configure in Definitions & Rules.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}

function toMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

// ============== Approvals ==============

function ApprovalsTab() {
  const requests = useRequests();
  const actor = useCurrentActor();
  const [filter, setFilter] = useState<"actionable" | "all" | "mine">("actionable");
  const [search, setSearch] = useState("");

  const list = useMemo(() => {
    return requests.filter((r) => {
      if (filter === "actionable" && !(r.status === "pending" && r.approvals.some((a) => a.decision === "pending" && a.approver === actor.name))) return false;
      if (filter === "mine" && r.employeeName !== actor.name) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!r.employeeName.toLowerCase().includes(q) && !r.reason.toLowerCase().includes(q) && !r.id.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [requests, filter, search, actor.name]);

  return (
    <div className="rounded-2xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div>
          <h3 className="font-display text-lg font-semibold">Approvals</h3>
          <p className="text-xs text-muted-foreground">Acting as <span className="font-medium text-foreground">{actor.name}</span> — actionable items show first.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 rounded-md border border-border bg-card p-1">
            {(["actionable", "all", "mine"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`rounded px-2 py-1 text-xs capitalize ${filter === f ? "bg-gradient-ai text-white" : "hover:bg-secondary/40"}`}>{f}</button>
            ))}
          </div>
          <label className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="h-8 w-44 rounded-md border border-border bg-card pl-7 pr-2 text-xs outline-none focus:border-ai/50" />
          </label>
        </div>
      </div>
      <ul className="divide-y divide-border">
        {list.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No requests match this filter.</li>}
        {list.map((r) => <ApprovalRow key={r.id} r={r} actor={actor.name} />)}
      </ul>
    </div>
  );
}

function ApprovalRow({ r, actor }: { r: LeaveRequest; actor: string }) {
  const [comment, setComment] = useState("");
  const myStep = r.approvals.find((a) => a.approver === actor && a.decision === "pending");
  const canCancelApproved = r.status === "approved" && (r.employeeName === actor || actor === "Priya Nair");
  const canWithdraw = r.status === "pending" && r.employeeName === actor;

  return (
    <li className="px-6 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium"><KindIcon k={r.kind} /> {r.employeeName}</span>
            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{r.id}</span>
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-muted-foreground">{getTypeName(r.typeCode)}</span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {fmtDate(r.from)}{r.fromTime ? ` ${r.fromTime}` : ""} → {fmtDate(r.to)}{r.toTime ? ` ${r.toTime}` : ""}
            </span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">· {r.unitCount} {r.kind === "permission" ? "hr" : "day"}{r.unitCount === 1 ? "" : "s"}</span>
            <StatusPill s={r.status} />
          </div>
          <div className="mt-1 text-sm text-muted-foreground">{r.reason}</div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
            {r.approvals.map((a, i) => (
              <span key={i} className={`rounded px-1.5 py-0.5 font-medium ${
                a.decision === "approved" ? "bg-success/15 text-success-foreground" :
                a.decision === "rejected" ? "bg-destructive/15 text-destructive" :
                "bg-warning/15 text-warning-foreground"
              }`}>
                {a.step}: {a.approver} {a.decision !== "pending" ? `· ${a.decision}` : ""}
              </span>
            ))}
            {r.cancelReason && (
              <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">cancel reason: {r.cancelReason}</span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          {myStep && (
            <>
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional comment"
                className="h-7 w-56 rounded-md border border-border bg-card px-2 text-xs outline-none focus:border-ai/50"
              />
              <div className="flex gap-1.5">
                <button
                  onClick={() => { approve(r.id, actor, comment || undefined); setComment(""); toast.success("Approved", { description: "Email logged to requester; HR CC'd." }); }}
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-success/15 px-2.5 text-xs font-medium text-success-foreground hover:bg-success/25"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  onClick={() => {
                    if (!comment.trim()) { toast.error("Add a reason for rejection"); return; }
                    reject(r.id, actor, comment.trim()); setComment(""); toast.success("Rejected", { description: "Email logged to requester; HR CC'd." });
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-destructive/15 px-2.5 text-xs font-medium text-destructive hover:bg-destructive/25"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
              </div>
            </>
          )}
          {canWithdraw && (
            <button
              onClick={() => {
                const reason = prompt("Reason for withdrawing this request?");
                if (reason) { withdrawRequest(r.id, reason); toast.success("Request withdrawn"); }
              }}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium hover:bg-secondary/40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Withdraw
            </button>
          )}
          {canCancelApproved && (
            <button
              onClick={() => {
                const reason = prompt("Reason for cancelling approved request?");
                if (reason) { cancelApproved(r.id, reason); toast.success("Approved request cancelled", { description: "Balance restored; emails logged." }); }
              }}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium hover:bg-secondary/40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Cancel approved
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

// ============== Balances ==============

function BalancesTab() {
  const employees = useAllEmployees();
  const types = useLeaveTypes();
  const balances = useBalances();
  const [empId, setEmpId] = useState(employees[0]?.id ?? "");
  const empBalances = balances.filter((b) => b.employeeId === empId);

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-lg font-semibold">Leave balances</h3>
        <select value={empId} onChange={(e) => setEmpId(e.target.value)} className={inputCls + " max-w-xs"}>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.n} — {e.role}</option>)}
        </select>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {types.map((t) => {
          const b = empBalances.find((x) => x.typeCode === t.code);
          if (!b) return null;
          const remaining = b.entitlement - b.used;
          const pct = b.entitlement === 0 ? 0 : Math.min(100, (b.used / b.entitlement) * 100);
          return (
            <div key={t.code} className="relative overflow-hidden rounded-xl border border-border p-4">
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${t.color}`} />
              <div className="flex items-center justify-between">
                <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{t.name}</div>
                <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{t.code}</span>
              </div>
              <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
                {remaining.toFixed(1)}<span className="ml-1 text-xs text-muted-foreground">/ {b.entitlement} {t.unit}{b.entitlement === 1 ? "" : "s"}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className={`h-full bg-gradient-to-r ${t.color}`} style={{ width: `${pct}%` }} />
              </div>
              <label className="mt-3 flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                Entitlement
                <input
                  type="number" min={0} value={b.entitlement}
                  onChange={(e) => setEntitlement(empId, t.code, Math.max(0, Number(e.target.value) || 0))}
                  className="h-7 w-20 rounded-md border border-border bg-card px-2 font-mono text-xs tabular-nums outline-none focus:border-ai/50"
                />
              </label>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============== Definitions & Rules ==============

function DefinitionsTab() {
  const types = useLeaveTypes();
  const rules = useLeaveRules();

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h3 className="font-display text-lg font-semibold">Leave types</h3>
            <p className="text-xs text-muted-foreground">Define the leave catalog and its accrual unit.</p>
          </div>
          <button
            onClick={() => {
              const code = prompt("New leave type code (e.g. BL)")?.toUpperCase().trim();
              if (!code) return;
              if (types.some((t) => t.code === code)) { toast.error("Code already exists"); return; }
              const name = prompt("Name (e.g. Bereavement Leave)")?.trim();
              if (!name) return;
              upsertLeaveType({ code, name, paid: true, color: "from-ai to-accent", unit: "day" });
              toast.success(`Created ${name}`);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> Add type
          </button>
        </div>
        <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-3">
          {types.map((t) => <LeaveTypeCard key={t.code} t={t} />)}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-6 py-4">
          <h3 className="font-display text-lg font-semibold">Leave rules</h3>
          <p className="text-xs text-muted-foreground">Set notice, max consecutive days, documentation, carry-forward, and auto-approval thresholds.</p>
        </div>
        <div className="space-y-3 p-6">
          {rules.map((r) => <RuleEditor key={r.typeCode} rule={r} />)}
        </div>
      </div>
    </div>
  );
}

function LeaveTypeCard({ t }: { t: LeaveType }) {
  const [draft, setDraft] = useState<LeaveType>(t);
  const dirty = JSON.stringify(draft) !== JSON.stringify(t);
  return (
    <div className="relative overflow-hidden rounded-xl border border-border p-4">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${draft.color}`} />
      <div className="flex items-center justify-between">
        <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-7 flex-1 rounded-md border border-border bg-card px-2 text-sm font-medium outline-none focus:border-ai/50" />
        <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{draft.code}</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
        <label className="flex items-center gap-1 text-muted-foreground">
          Unit
          <select value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as "day" | "hour" })} className="h-7 flex-1 rounded-md border border-border bg-card px-2 text-xs outline-none focus:border-ai/50">
            <option value="day">day</option>
            <option value="hour">hour</option>
          </select>
        </label>
        <label className="flex items-center gap-1 text-muted-foreground">
          <input type="checkbox" checked={draft.paid} onChange={(e) => setDraft({ ...draft, paid: e.target.checked })} className="h-3 w-3 accent-primary" />
          Paid
        </label>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1">
        <button
          onClick={() => { if (confirm(`Delete ${draft.name}?`)) { deleteLeaveType(draft.code); toast.success("Type deleted"); } }}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[11px] text-muted-foreground hover:border-destructive/40 hover:text-destructive"
        >
          <Trash2 className="h-3 w-3" /> Delete
        </button>
        <button
          disabled={!dirty}
          onClick={() => { upsertLeaveType(draft); toast.success("Saved"); }}
          className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-[11px] font-medium text-primary-foreground disabled:opacity-50"
        >
          <Save className="h-3 w-3" /> Save
        </button>
      </div>
    </div>
  );
}

function RuleEditor({ rule }: { rule: LeaveRule }) {
  const [draft, setDraft] = useState<LeaveRule>(rule);
  const dirty = JSON.stringify(draft) !== JSON.stringify(rule);

  return (
    <div className="rounded-xl border border-border">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/30 px-4 py-2">
        <div className="text-sm font-medium">{getTypeName(rule.typeCode)} <span className="ml-1 font-mono text-[10px] text-muted-foreground">{rule.typeCode}</span></div>
        <button
          disabled={!dirty}
          onClick={() => { updateRule(draft); toast.success("Rule updated"); }}
          className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-[11px] font-medium text-primary-foreground disabled:opacity-50"
        >
          <Save className="h-3 w-3" /> Save
        </button>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <NumField label="Min notice (days)" value={draft.minNoticeDays} onChange={(v) => setDraft({ ...draft, minNoticeDays: v })} />
        <NumField label="Max consecutive (0=∞)" value={draft.maxConsecutive} onChange={(v) => setDraft({ ...draft, maxConsecutive: v })} />
        <NumField label="Doc required after (days)" value={draft.requiresDocAfterDays} onChange={(v) => setDraft({ ...draft, requiresDocAfterDays: v })} />
        <NumField label="Carry-forward cap" value={draft.carryForwardCap} onChange={(v) => setDraft({ ...draft, carryForwardCap: v })} />
        <NumField label="Auto-approve under" value={draft.autoApproveUnderDays} onChange={(v) => setDraft({ ...draft, autoApproveUnderDays: v })} />
        <Field label="Lapse policy">
          <select value={draft.lapsePolicy} onChange={(e) => setDraft({ ...draft, lapsePolicy: e.target.value as LeaveRule["lapsePolicy"] })} className={inputCls}>
            <option value="none">None</option>
            <option value="year-end">Year-end</option>
            <option value="rolling-12m">Rolling 12 months</option>
          </select>
        </Field>
        <label className="flex items-end gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={draft.allowHalfDay} onChange={(e) => setDraft({ ...draft, allowHalfDay: e.target.checked })} className="h-3 w-3 accent-primary" />
          Allow half-day
        </label>
        <Field label="Notes">
          <input value={draft.notes ?? ""} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} className={inputCls} placeholder="Optional" />
        </Field>
      </div>
    </div>
  );
}

// ============== Biometric ==============

function BiometricTab() {
  const punches = usePunches();
  const employees = useAllEmployees();
  const [csv, setCsv] = useState("employeeId,date,inAt,outAt,source\nEMP-1031,2026-05-08,09:05,18:22,biometric\nEMP-0915,2026-05-08,09:18,17:55,access-control");

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold">Biometric / access-control import</h3>
            <p className="text-xs text-muted-foreground">Paste CSV from your device (header: <code className="rounded bg-secondary px-1">employeeId,date,inAt,outAt,source</code>) or load a sample feed.</p>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={() => {
                const sample = [
                  `${employees[0]?.id ?? "EMP-1002"},${new Date().toISOString().slice(0,10)},08:55,17:48,biometric`,
                  `${employees[1]?.id ?? "EMP-1024"},${new Date().toISOString().slice(0,10)},09:12,18:35,access-control`,
                  `${employees[2]?.id ?? "EMP-1031"},${new Date().toISOString().slice(0,10)},,,biometric`,
                ].join("\n");
                setCsv("employeeId,date,inAt,outAt,source\n" + sample);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs hover:bg-secondary/40"
            >
              Sample feed
            </button>
            <button
              onClick={() => { if (confirm("Clear all imported punches?")) { clearPunches(); toast.success("Punches cleared"); } }}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs hover:bg-secondary/40"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
          </div>
        </div>

        <textarea
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={6}
          className={inputCls + " mt-4 resize-none font-mono text-xs"}
        />
        <div className="mt-3 flex justify-end">
          <button
            onClick={() => {
              const rows = parseCsvPunches(csv);
              if (rows.length === 0) { toast.error("No valid rows found"); return; }
              const n = importPunches(rows);
              toast.success(`Imported ${n} punch record${n === 1 ? "" : "s"}`);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-4 text-sm font-medium text-white shadow-glow"
          >
            <Upload className="h-4 w-4" /> Import & reconcile
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-6 py-4">
          <h3 className="font-display text-lg font-semibold">Reconciled attendance</h3>
          <p className="text-xs text-muted-foreground">Punches cross-checked against approved leave / on-duty / permission requests.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/30 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left">Employee</th>
                <th className="px-4 py-2 text-left">Date</th>
                <th className="px-4 py-2 text-left">In / Out</th>
                <th className="px-4 py-2 text-left">Source</th>
                <th className="px-4 py-2 text-left">Reconciliation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {punches.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">No punches imported yet.</td></tr>
              )}
              {punches.map((p) => {
                const r = reconcilePunch(p);
                const tone = r === "present" ? "bg-success/15 text-success-foreground" :
                  r === "absent" ? "bg-destructive/15 text-destructive" :
                  "bg-ai/15 text-ai";
                const emp = employees.find((e) => e.id === p.employeeId);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-2"><span className="font-medium">{emp?.n ?? p.employeeId}</span><div className="font-mono text-[10px] text-muted-foreground">{p.employeeId}</div></td>
                    <td className="px-4 py-2 font-mono text-xs">{p.date}</td>
                    <td className="px-4 py-2 font-mono text-xs">{p.inAt ?? "—"} / {p.outAt ?? "—"}</td>
                    <td className="px-4 py-2 text-xs text-muted-foreground">{p.source}</td>
                    <td className="px-4 py-2"><span className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${tone}`}>{r}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============== Email log ==============

const HR_NAME = "Priya Nair";
type EmailKind = "submission" | "approval" | "rejection" | "cancellation" | "withdrawal";
const KIND_FILTERS: { value: "all" | EmailKind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "submission", label: "Submission" },
  { value: "approval", label: "Approval" },
  { value: "rejection", label: "Rejection" },
  { value: "cancellation", label: "Cancellation" },
  { value: "withdrawal", label: "Withdrawal" },
];

function EmailLogTab({ log }: { log: ReturnType<typeof useEmailLog> }) {
  const [kind, setKind] = useState<"all" | EmailKind>("all");
  const [q, setQ] = useState("");
  const [hrOnly, setHrOnly] = useState(false);
  const [sort, setSort] = useState<"newest" | "oldest" | "kind">("newest");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [advOpen, setAdvOpen] = useState(false);
  const [subjectQ, setSubjectQ] = useState("");
  const [recipientQ, setRecipientQ] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: log.length, submission: 0, approval: 0, rejection: 0, cancellation: 0, withdrawal: 0 };
    log.forEach((e) => { c[e.kind] = (c[e.kind] || 0) + 1; });
    return c;
  }, [log]);

  // Parse YYYY-MM-DD as a local-time boundary (start or end of day).
  const parseDayBoundary = (s: string, end: boolean): number | null => {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    const [, y, mo, d] = m;
    const dt = new Date(Number(y), Number(mo) - 1, Number(d));
    if (isNaN(dt.getTime())) return null;
    if (end) dt.setHours(23, 59, 59, 999);
    else dt.setHours(0, 0, 0, 0);
    return dt.getTime();
  };

  const rawFromTs = parseDayBoundary(fromDate, false);
  const rawToTs = parseDayBoundary(toDate, true);
  const rangeInvalid = rawFromTs !== null && rawToTs !== null && rawFromTs > rawToTs;
  // If the user inverts the range, swap the bounds so results still make sense.
  const fromTs = rangeInvalid ? rawToTs && parseDayBoundary(toDate, false) : rawFromTs;
  const toTs = rangeInvalid ? rawFromTs && parseDayBoundary(fromDate, true) : rawToTs;

  const filtered = useMemo(() => {
    const KIND_ORDER: Record<EmailKind, number> = { submission: 0, approval: 1, rejection: 2, cancellation: 3, withdrawal: 4 };
    const needle = q.trim().toLowerCase();
    const subjN = subjectQ.trim().toLowerCase();
    const recipN = recipientQ.trim().toLowerCase();
    const list = log.filter((e) => {
      if (kind !== "all" && e.kind !== kind) return false;
      if (hrOnly && !e.cc.includes(HR_NAME) && !e.to.includes(HR_NAME)) return false;
      if (fromTs !== null && e.ts < fromTs) return false;
      if (toTs !== null && e.ts > toTs) return false;
      if (subjN && !e.subject.toLowerCase().includes(subjN)) return false;
      if (recipN) {
        const recips = [...e.to, ...e.cc].join(",").toLowerCase();
        if (!recips.includes(recipN)) return false;
      }
      if (!needle) return true;
      return (
        e.subject.toLowerCase().includes(needle) ||
        e.body.toLowerCase().includes(needle) ||
        e.kind.toLowerCase().includes(needle) ||
        e.to.join(",").toLowerCase().includes(needle) ||
        e.cc.join(",").toLowerCase().includes(needle)
      );
    });
    const sorted = [...list];
    if (sort === "newest") sorted.sort((a, b) => b.ts - a.ts);
    else if (sort === "oldest") sorted.sort((a, b) => a.ts - b.ts);
    else sorted.sort((a, b) => (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) || (b.ts - a.ts));
    return sorted;
  }, [log, kind, q, hrOnly, sort, subjectQ, recipientQ, fromTs, toTs]);

  const hrCount = useMemo(() => log.filter((e) => e.cc.includes(HR_NAME) || e.to.includes(HR_NAME)).length, [log]);
  const advActive = !!(subjectQ || recipientQ || fromDate || toDate);
  const resetAdvanced = () => { setSubjectQ(""); setRecipientQ(""); setFromDate(""); setToDate(""); };

  return (
    <div className="rounded-2xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div>
          <h3 className="font-display text-lg font-semibold">Notification log</h3>
          <p className="text-xs text-muted-foreground">Filter by event type or recipient. HR ({HR_NAME}) is CC'd on every approval, rejection and cancellation.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{filtered.length} / {log.length} shown</span>
          <span className="rounded-full bg-ai/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-ai">{hrCount} HR-CC'd</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-3">
        {KIND_FILTERS.map((f) => {
          const active = kind === f.value;
          return (
            <button
              key={f.value}
              type="button"
              onClick={() => setKind(f.value)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${active ? "border-ai/50 bg-ai/10 text-ai" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
            >
              {f.label}
              <span className="ml-1.5 font-mono text-[10px] tabular-nums opacity-70">{counts[f.value] ?? 0}</span>
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" checked={hrOnly} onChange={(e) => setHrOnly(e.target.checked)} className="h-3.5 w-3.5" />
            HR recipient only
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search subject, body, recipients…"
              className="h-8 w-64 rounded-md border border-border bg-card pl-7 pr-2 text-xs outline-none focus:border-ai/50"
            />
          </div>
          <button
            type="button"
            onClick={() => setAdvOpen((v) => !v)}
            className={`h-8 rounded-md border px-2 text-xs transition ${advOpen || advActive ? "border-ai/50 bg-ai/10 text-ai" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
            aria-expanded={advOpen}
          >
            Advanced{advActive ? " ●" : ""}
          </button>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as "newest" | "oldest" | "kind")}
            className="h-8 rounded-md border border-border bg-card px-2 text-xs outline-none focus:border-ai/50"
            aria-label="Sort emails"
          >
            <option value="newest">Sort: Newest first</option>
            <option value="oldest">Sort: Oldest first</option>
            <option value="kind">Sort: By kind</option>
          </select>
        </div>
      </div>

      {advOpen && (
        <div className="grid gap-3 border-b border-border bg-secondary/20 px-6 py-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="flex flex-col gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Subject contains
            <input
              value={subjectQ}
              onChange={(e) => setSubjectQ(e.target.value)}
              placeholder="e.g. approved"
              className="h-8 rounded-md border border-border bg-card px-2 text-xs normal-case tracking-normal text-foreground outline-none focus:border-ai/50"
            />
          </label>
          <label className="flex flex-col gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Kind
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "all" | EmailKind)}
              className="h-8 rounded-md border border-border bg-card px-2 text-xs normal-case tracking-normal text-foreground outline-none focus:border-ai/50"
            >
              {KIND_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>{f.label} ({counts[f.value] ?? 0})</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Recipient (To/CC)
            <input
              value={recipientQ}
              onChange={(e) => setRecipientQ(e.target.value)}
              placeholder="e.g. Priya"
              className="h-8 rounded-md border border-border bg-card px-2 text-xs normal-case tracking-normal text-foreground outline-none focus:border-ai/50"
            />
          </label>
          <label className="flex flex-col gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            From date
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-8 rounded-md border border-border bg-card px-2 text-xs normal-case tracking-normal text-foreground outline-none focus:border-ai/50"
            />
          </label>
          <label className="flex flex-col gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            To date
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className="h-8 rounded-md border border-border bg-card px-2 text-xs normal-case tracking-normal text-foreground outline-none focus:border-ai/50"
            />
          </label>
          <div className="flex items-end justify-between gap-2 sm:col-span-2 lg:col-span-5">
            <p className={`text-[11px] ${rangeInvalid ? "text-destructive" : "text-muted-foreground"}`}>
              {rangeInvalid
                ? `From date is after To date — showing results between ${toDate} and ${fromDate}.`
                : "Date range is inclusive of both endpoints (local time)."}
            </p>
            <button
              type="button"
              onClick={resetAdvanced}
              disabled={!advActive}
              className="h-8 rounded-md border border-border bg-card px-3 text-xs text-muted-foreground transition hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              Reset advanced
            </button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-border">
        {filtered.length === 0 && (
          <li className="p-6 text-center text-sm text-muted-foreground">
            {log.length === 0 ? "No notifications yet — submit or approve a request to populate." : "No emails match the current filters."}
          </li>
        )}
        {filtered.map((e) => {
          const hrCc = e.cc.includes(HR_NAME);
          const hrTo = e.to.includes(HR_NAME);
          return (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => setSelectedId(e.id)}
                className="block w-full px-6 py-4 text-left transition hover:bg-secondary/40 focus:bg-secondary/40 focus:outline-none"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-medium">{e.subject}</span>
                      <KindBadge k={e.kind} />
                      {(hrCc || hrTo) && (
                        <span className="rounded bg-ai/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ai">
                          HR {hrTo ? "TO" : "CC"}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-[11px] text-muted-foreground">
                      <span className="font-medium">To:</span> {e.to.join(", ")}
                      {e.cc.length > 0 && <> · <span className="font-medium">CC:</span> {e.cc.join(", ")}</>}
                    </div>
                    <p className="mt-1 line-clamp-1 text-[11px] text-muted-foreground/80">{e.body.split("\n")[0]}</p>
                  </div>
                  <span className="font-mono text-[10px] text-muted-foreground">{fmtTs(e.ts)}</span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      <EmailDetailDrawer
        list={filtered}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}

function EmailDetailDrawer({
  list,
  selectedId,
  onSelect,
  onClose,
}: {
  list: ReturnType<typeof useEmailLog>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  const idx = selectedId ? list.findIndex((e) => e.id === selectedId) : -1;
  const entry = idx >= 0 ? list[idx] : null;
  const prev = idx >= 0 && list.length > 0 ? list[(idx - 1 + list.length) % list.length] : null;
  const next = idx >= 0 && list.length > 0 ? list[(idx + 1) % list.length] : null;

  useEffect(() => {
    if (selectedId && idx === -1) onClose();
  }, [selectedId, idx, onClose]);

  useEffect(() => {
    if (!entry) return;
    const handler = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowLeft" && prev) { ev.preventDefault(); onSelect(prev.id); }
      else if (ev.key === "ArrowRight" && next) { ev.preventDefault(); onSelect(next.id); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [entry, prev, next, onSelect]);

  return (
    <Sheet open={!!entry} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        {entry && (
          <>
            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {idx + 1} of {list.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => prev && onSelect(prev.id)}
                  disabled={!prev}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs text-foreground/80 transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Previous email"
                  title={prev ? prev.subject : "No previous"}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => next && onSelect(next.id)}
                  disabled={!next}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs text-foreground/80 transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Next email"
                  title={next ? next.subject : "No next"}
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <SheetHeader className="space-y-2 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <KindBadge k={entry.kind} />
                {(entry.cc.includes(HR_NAME) || entry.to.includes(HR_NAME)) && (
                  <span className="rounded bg-ai/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ai">
                    HR {entry.to.includes(HR_NAME) ? "TO" : "CC"}
                  </span>
                )}
              </div>
              <SheetTitle className="font-display text-base leading-snug">{entry.subject}</SheetTitle>
              <SheetDescription className="font-mono text-[11px]">{fmtTs(entry.ts)}</SheetDescription>
            </SheetHeader>

            <div className="mt-5 space-y-4">
              <RecipientBlock label={`To (${entry.to.length})`} names={entry.to} />
              <RecipientBlock label={`CC (${entry.cc.length})`} names={entry.cc} />

              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Body</div>
                <pre className="whitespace-pre-wrap rounded-lg border border-border bg-secondary/30 p-3 font-mono text-[11px] text-foreground/80">{entry.body}</pre>
              </div>

              {entry.requestId && (
                <div className="rounded-lg border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground">
                  <span className="font-semibold uppercase tracking-wider">Request ID:</span>{" "}
                  <span className="font-mono">{entry.requestId}</span>
                </div>
              )}

              <p className="text-[10px] text-muted-foreground/70">Tip: use ← / → arrow keys to browse.</p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function RecipientBlock({ label, names }: { label: string; names: string[] }) {
  return (
    <div>
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
      {names.length === 0 ? (
        <p className="text-[11px] italic text-muted-foreground">None</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {names.map((n, i) => {
            const isHr = n === HR_NAME;
            return (
              <li
                key={i}
                className={`rounded-full border px-2 py-0.5 text-[11px] ${isHr ? "border-ai/40 bg-ai/10 font-semibold text-ai" : "border-border bg-secondary text-foreground/80"}`}
              >
                {n}{isHr ? " · HR" : ""}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function KindBadge({ k }: { k: "submission" | "approval" | "rejection" | "cancellation" | "withdrawal" }) {
  const tone =
    k === "approval" ? "bg-success/15 text-success-foreground" :
    k === "rejection" ? "bg-destructive/15 text-destructive" :
    k === "cancellation" || k === "withdrawal" ? "bg-secondary text-muted-foreground" :
    "bg-warning/15 text-warning-foreground";
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${tone}`}>{k}</span>;
}

// ============== Shared bits ==============

const inputCls = "h-9 w-full rounded-md border border-border bg-card px-2.5 text-sm outline-none focus:border-ai/50";

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <label className={`flex flex-col gap-1 ${full ? "sm:col-span-2" : ""}`}>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <Field label={label}>
      <input type="number" min={0} value={value} onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))} className={inputCls + " font-mono tabular-nums"} />
    </Field>
  );
}
