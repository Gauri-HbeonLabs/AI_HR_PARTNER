// Status Reports (DSR / WSR / MSR) — aggregates work output for every
// teammate (humans + AI agents) over a chosen period and scores their
// performance. Pulls from the local DSR store (humans) and the agentic
// assignments store (humans + AI agents) so a single prototype dataset
// drives daily / weekly / monthly views.

import { employees as humanEmployees } from "./employees";
import { listAgents, listAssignments, type Assignment } from "./agenticStore";
import { listDsrsForEmployees, type DsrEntry } from "./dsrStore";

export type Period = "daily" | "weekly" | "monthly";
export type TeammateKind = "human" | "agent";

export type StatusReport = {
  id: string;
  name: string;
  role: string;
  kind: TeammateKind;
  // Work activity in the period
  tasksDone: number;       // assignments verified
  tasksPending: number;    // open / in_progress / submitted
  tasksRejected: number;
  tasksTotal: number;
  // Human-only DSR signals
  dsrDays: number;         // # of approved/pending DSRs filed in the period
  dsrHours: number;        // total hours logged in DSRs in the period
  expectedDays: number;    // working days in the period (humans)
  // Derived
  verificationRate: number; // 0..1 — verified / reviewed
  score: number;            // 0..100 — composite performance score
  badge: "Top" | "Solid" | "At risk" | "Idle";
  highlights: string[];     // bullet items for the narrative card
  recentTasks: { title: string; status: Assignment["status"]; at: string }[];
  recentDsrs: { date: string; hours: number; tasks: number }[];
};

function startOfDay(d: Date) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function periodRange(period: Period, anchor = new Date()): { start: Date; end: Date; label: string } {
  const end = startOfDay(anchor);
  const start = new Date(end);
  if (period === "daily") {
    return { start, end, label: ymd(end) };
  }
  if (period === "weekly") {
    // ISO-ish: last 7 days inclusive
    start.setDate(end.getDate() - 6);
    return { start, end, label: `${ymd(start)} → ${ymd(end)}` };
  }
  // monthly — calendar month containing anchor
  start.setDate(1);
  const monthEnd = new Date(end.getFullYear(), end.getMonth() + 1, 0);
  return { start, end: monthEnd, label: start.toLocaleString(undefined, { month: "long", year: "numeric" }) };
}

function workingDays(start: Date, end: Date): number {
  let n = 0;
  const d = new Date(start);
  while (d <= end) {
    const w = d.getDay();
    if (w !== 0 && w !== 6) n++;
    d.setDate(d.getDate() + 1);
  }
  return Math.max(1, n);
}

function inRange(iso: string | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= start.getTime() && t <= end.getTime() + 24 * 3600 * 1000 - 1;
}

function scoreFor(kind: TeammateKind, r: Omit<StatusReport, "score" | "badge" | "highlights" | "recentTasks" | "recentDsrs">): number {
  const expectedThroughput = kind === "agent" ? Math.max(1, r.expectedDays * 1.5) : Math.max(1, r.expectedDays * 0.8);
  const throughput = Math.min(1, r.tasksDone / expectedThroughput);
  const reviewed = r.tasksDone + r.tasksRejected;
  const verif = reviewed === 0 ? (r.tasksDone > 0 ? 1 : 0.5) : r.tasksDone / reviewed;
  if (kind === "agent") {
    return Math.round((verif * 0.5 + throughput * 0.5) * 100);
  }
  const dsrRatio = Math.min(1, r.dsrDays / r.expectedDays);
  return Math.round((verif * 0.4 + throughput * 0.4 + dsrRatio * 0.2) * 100);
}

function badgeFor(score: number, tasksTotal: number): StatusReport["badge"] {
  if (tasksTotal === 0) return "Idle";
  if (score >= 85) return "Top";
  if (score >= 65) return "Solid";
  return "At risk";
}

export function computeReports(period: Period, anchor = new Date()): { range: { start: Date; end: Date; label: string }; reports: StatusReport[] } {
  const range = periodRange(period, anchor);
  const wd = workingDays(range.start, range.end);

  const allAssignments = listAssignments();
  const inPeriodAssignments = allAssignments.filter((a) => {
    // include if created OR submitted/reviewed inside the range
    return inRange(a.createdAt, range.start, range.end) ||
      inRange(a.submittedAt, range.start, range.end) ||
      inRange(a.reviewedAt, range.start, range.end);
  });

  const humanIds = humanEmployees.map((e) => e.id);
  const dsrsByEmp = new Map<string, DsrEntry[]>();
  for (const e of listDsrsForEmployees(humanIds, 60)) {
    if (e.date < ymd(range.start) || e.date > ymd(range.end)) continue;
    const list = dsrsByEmp.get(e.empId) ?? [];
    list.push(e);
    dsrsByEmp.set(e.empId, list);
  }

  const buildFor = (id: string, name: string, role: string, kind: TeammateKind): StatusReport => {
    const mine = inPeriodAssignments.filter((a) => a.assigneeKind === kind && a.assigneeId === id);
    const tasksDone = mine.filter((a) => a.status === "verified").length;
    const tasksRejected = mine.filter((a) => a.status === "rejected").length;
    const tasksPending = mine.filter((a) => a.status === "open" || a.status === "in_progress" || a.status === "submitted").length;
    const dsrs = dsrsByEmp.get(id) ?? [];
    const dsrDays = dsrs.length;
    const dsrHours = Math.round(dsrs.reduce((s, d) => s + d.totalHours, 0) * 10) / 10;
    const base = {
      id, name, role, kind,
      tasksDone, tasksPending, tasksRejected,
      tasksTotal: mine.length,
      dsrDays, dsrHours,
      expectedDays: wd,
      verificationRate: (tasksDone + tasksRejected) === 0 ? 0 : tasksDone / (tasksDone + tasksRejected),
    };
    const score = scoreFor(kind, base);
    const badge = badgeFor(score, base.tasksTotal + dsrDays);
    const highlights: string[] = [];
    if (tasksDone > 0) highlights.push(`${tasksDone} verified deliverable${tasksDone === 1 ? "" : "s"}`);
    if (tasksPending > 0) highlights.push(`${tasksPending} in flight`);
    if (tasksRejected > 0) highlights.push(`${tasksRejected} needing rework`);
    if (kind === "human") {
      highlights.push(`${dsrDays}/${wd} DSRs · ${dsrHours}h logged`);
    } else {
      const sr = (tasksDone + tasksRejected) > 0 ? Math.round((tasksDone / (tasksDone + tasksRejected)) * 100) : null;
      if (sr !== null) highlights.push(`${sr}% verification rate`);
    }
    if (highlights.length === 0) highlights.push("No activity in this period");
    const recentTasks = mine
      .slice()
      .sort((a, b) => (b.submittedAt ?? b.createdAt).localeCompare(a.submittedAt ?? a.createdAt))
      .slice(0, 5)
      .map((a) => ({ title: a.title, status: a.status, at: a.submittedAt ?? a.createdAt }));
    const recentDsrs = dsrs
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5)
      .map((d) => ({ date: d.date, hours: d.totalHours, tasks: d.tasks.length }));
    return { ...base, score, badge, highlights, recentTasks, recentDsrs };
  };

  const humanReports = humanEmployees.map((e) => buildFor(e.id, e.n, e.role, "human"));
  const agentReports = listAgents().map((a) => buildFor(a.id, a.name, a.role, "agent"));

  const reports = [...humanReports, ...agentReports].sort((a, b) => b.score - a.score);
  return { range, reports };
}
