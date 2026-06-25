import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Clock, MapPin, Fingerprint, Coffee, Sun, Moon, Filter, Download } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { PunchMap } from "@/components/PunchMap";

export const Route = createFileRoute("/attendance")({
  head: () => ({ meta: [{ title: "Attendance · OnCloud HCM" }, { name: "description", content: "24-hour shift attendance and overtime engineering." }] }),
  component: Attendance,
});

const hours = Array.from({ length: 24 }, (_, h) => ({
  hr: `${h.toString().padStart(2, "0")}`,
  shiftA: h >= 6 && h < 14 ? 80 + Math.round(Math.random() * 12) : 0,
  shiftB: h >= 14 && h < 22 ? 70 + Math.round(Math.random() * 14) : 0,
  shiftC: (h >= 22 || h < 6) ? 40 + Math.round(Math.random() * 12) : 0,
}));

const punches = [
  { name: "Vikram Singh", id: "EMP-1024", dept: "Manufacturing", shift: "A", inT: "05:58", outT: "—", method: "Biometric", status: "On floor" },
  { name: "Anjali Reddy", id: "EMP-1031", dept: "Quality", shift: "A", inT: "06:02", outT: "—", method: "Geofence", status: "On floor" },
  { name: "Rahul Sharma", id: "EMP-0987", dept: "Logistics", shift: "B", inT: "13:55", outT: "—", method: "Biometric", status: "On floor" },
  { name: "Priya Nair", id: "EMP-1002", dept: "HR", shift: "A", inT: "08:32", outT: "—", method: "Web", status: "On floor" },
  { name: "Mohammed Aslam", id: "EMP-1110", dept: "Manufacturing", shift: "C", inT: "21:48", outT: "06:05", method: "Biometric", status: "Punched out" },
  { name: "Sneha Iyer", id: "EMP-0915", dept: "Design", shift: "A", inT: "09:14", outT: "—", method: "Geofence", status: "Late" },
];

function Attendance() {
  const [resolved, setResolved] = useState<Record<string, "approved" | "rejected">>({});
  function exportMuster() {
    const header = "Employee,ID,Dept,Shift,In,Out,Method,Status\n";
    const rows = punches.map((p) => `${p.name},${p.id},${p.dept},${p.shift},${p.inT},${p.outT},${p.method},${p.status}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `muster-roll-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Muster roll exported");
  }
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="OSH Code 2020 · 48hr cap"
        title="Attendance & Shifts"
        description="Real-time view across biometric, geofence, and web punch-ins. Night-shift differential auto-calculated."
        actions={
          <>
            <button onClick={() => toast("Filter panel — coming soon")} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"><Filter className="h-4 w-4" /> Filter</button>
            <button onClick={exportMuster} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground"><Download className="h-4 w-4" /> Muster roll</button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Present today" value="221 / 248" delta={1.2} icon={<Fingerprint className="h-5 w-5" />} accent="ai" />
        <StatCard label="On break" value="14" icon={<Coffee className="h-5 w-5" />} footer="Avg 18 min" />
        <StatCard label="Overtime hrs (wk)" value="312" delta={-6.4} icon={<Clock className="h-5 w-5" />} accent="warning" footer="Within 48-hr cap" />
        <StatCard label="Field duty" value="9" icon={<MapPin className="h-5 w-5" />} footer="GPS verified" />
      </div>

      <PunchMap />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold">24-hour shift density</h3>
            <div className="flex gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><Sun className="h-3 w-3" /> A 06–14</span>
              <span className="inline-flex items-center gap-1"><Sun className="h-3 w-3" /> B 14–22</span>
              <span className="inline-flex items-center gap-1"><Moon className="h-3 w-3" /> C 22–06</span>
            </div>
          </div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hours} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.01 250)" vertical={false} />
                <XAxis dataKey="hr" tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="shiftA" stackId="s" fill="oklch(0.72 0.16 200)" radius={[0, 0, 0, 0]} />
                <Bar dataKey="shiftB" stackId="s" fill="oklch(0.62 0.22 295)" />
                <Bar dataKey="shiftC" stackId="s" fill="oklch(0.4 0.08 265)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <h3 className="font-display text-lg font-semibold">Pending OT approvals</h3>
          <p className="text-sm text-muted-foreground">Paid at 2× under Code on Wages.</p>
          <ul className="mt-4 space-y-3 text-sm">
            {[
              { n: "Vikram Singh", h: 2.5, r: "Line stoppage recovery" },
              { n: "Mohammed Aslam", h: 1.0, r: "Night shift handover" },
              { n: "Logistics pod (4)", h: 6.0, r: "Pilot shipment dispatch" },
            ].map((o) => {
              const state = resolved[o.n];
              return (
              <li key={o.n} className="rounded-lg border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{o.n}</span>
                  <span className="font-mono text-xs">{o.h}h</span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{o.r}</div>
                <div className="mt-2 flex items-center gap-2">
                  {state ? (
                    <span className={`rounded-md px-2 py-1 text-xs font-medium ${state === "approved" ? "bg-success/15 text-success-foreground" : "bg-destructive/10 text-destructive"}`}>
                      {state === "approved" ? "Approved" : "Rejected"}
                    </span>
                  ) : (
                    <>
                      <button onClick={() => { setResolved((p) => ({ ...p, [o.n]: "approved" })); toast.success(`Approved ${o.h}h OT for ${o.n}`); }} className="rounded-md bg-success/15 px-2 py-1 text-xs font-medium text-success-foreground hover:bg-success/25">Approve</button>
                      <button onClick={() => { setResolved((p) => ({ ...p, [o.n]: "rejected" })); toast(`Rejected OT for ${o.n}`); }} className="rounded-md bg-secondary px-2 py-1 text-xs font-medium hover:bg-muted">Reject</button>
                    </>
                  )}
                </div>
              </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h3 className="font-display text-lg font-semibold">Live punch log</h3>
          <span className="text-xs text-muted-foreground">Auto-syncing every 30s</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-secondary/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-6 py-3 font-medium">Employee</th>
                <th className="px-3 py-3 font-medium">Dept</th>
                <th className="px-3 py-3 font-medium">Shift</th>
                <th className="px-3 py-3 font-medium">In</th>
                <th className="px-3 py-3 font-medium">Out</th>
                <th className="px-3 py-3 font-medium">Method</th>
                <th className="px-6 py-3 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {punches.map((p) => (
                <tr key={p.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30">
                  <td className="px-6 py-3">
                    <div className="font-medium">{p.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">{p.id}</div>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{p.dept}</td>
                  <td className="px-3 py-3"><span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">{p.shift}</span></td>
                  <td className="px-3 py-3 font-mono tabular-nums">{p.inT}</td>
                  <td className="px-3 py-3 font-mono tabular-nums text-muted-foreground">{p.outT}</td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">{p.method}</td>
                  <td className="px-6 py-3 text-right">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      p.status === "On floor" ? "bg-success/15 text-success-foreground"
                      : p.status === "Late" ? "bg-warning/20 text-warning-foreground"
                      : "bg-secondary text-muted-foreground"
                    }`}>{p.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
