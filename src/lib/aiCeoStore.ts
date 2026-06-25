import { useSyncExternalStore } from "react";

export type SignalTone = "warning" | "success" | "ai" | "info";
export type SignalStatus = "pending" | "applied" | "dismissed";

export type CriticalTask = {
  name: string;
  owner: string;
  pct: number;
  risk: "low" | "med" | "high";
};

export type Activity = { id: string; t: string; a: string; m: string };

export type ComplianceItem = { key: string; ok: boolean };

// Widget keys live on the dashboard. Sub-targets use "key:identifier".
export type WidgetTarget =
  | "stat-workforce"
  | "stat-onfloor"
  | "stat-payroll"
  | "stat-compliance"
  | "compliance-gauge"
  | "critical-path"
  | "activity"
  | `compliance-item:${string}`
  | `critical-path:${string}`;

export type Signal = {
  id: string;
  tone: SignalTone;
  title: string;
  body: string;
  source: string;
  confidence: number; // 0-100
  reasoning: string[];
  suggestion: string;
  impact: string[];
  /** Dashboard widgets / list items that this signal will mutate when applied. */
  targets: WidgetTarget[];
  /** Friendly labels for the targets, in the same order. */
  targetLabels: string[];
  status: SignalStatus;
};

export type State = {
  stats: {
    workforce: number;
    onFloor: number;
    onFloorPct: number;
    payrollLakh: number;
    openCompliance: number;
  };
  complianceScore: number;
  complianceItems: ComplianceItem[];
  criticalPath: CriticalTask[];
  activity: Activity[];
  signals: Signal[];
  /** Currently selected signal — used to highlight affected widgets on the dashboard. */
  selectedSignalId: string | null;
};

const initial: State = {
  stats: { workforce: 248, onFloor: 221, onFloorPct: 89, payrollLakh: 78.4, openCompliance: 3 },
  complianceScore: 94,
  complianceItems: [
    { key: "Code on Wages", ok: true },
    { key: "OSH Code 2020", ok: true },
    { key: "Social Security Code", ok: true },
    { key: "DPDP Act 2023", ok: false },
  ],
  criticalPath: [
    { name: "Industrial Design", owner: "K. Iyer", pct: 100, risk: "low" },
    { name: "Prototype Build", owner: "Manufacturing Wing", pct: 72, risk: "high" },
    { name: "QA & Bug Bash", owner: "QA Pod", pct: 18, risk: "med" },
    { name: "Pilot Shipment", owner: "Logistics", pct: 0, risk: "low" },
  ],
  activity: [
    { id: "a1", t: "2m", a: "Project Sentinel", m: "Re-prioritised 4 tasks on Critical Path of Omega-V2" },
    { id: "a2", t: "11m", a: "HR Vitality", m: "Flagged turnover risk: Anjali R. (Sales) — 3 missed 1:1s" },
    { id: "a3", t: "27m", a: "Payroll Engine", m: "Validated PF ECR v2.0 file (₹78.4L, 248 records)" },
    { id: "a4", t: "1h", a: "Meeting Scribe", m: "Extracted 7 action items from MRM with owners assigned" },
    { id: "a5", t: "2h", a: "Inspector Liaison", m: "Updated Muster Roll register — Shram Suvidha synced" },
  ],
  signals: [
    {
      id: "omega-reallocate",
      tone: "warning",
      title: "Project Omega at risk",
      body: "15% rise in absenteeism in Manufacturing wing correlates with a 4-day prototype delay.",
      source: "Project Sentinel · 03:14 IST",
      confidence: 88,
      reasoning: [
        "Manufacturing wing absenteeism +15% over 7-day baseline",
        "Prototype Build burndown trailing plan by 4.1 days",
        "Project Helios has 38% slack on engineering pod (3 idle days/wk)",
      ],
      suggestion: "Reassign 2 engineers from Helios to Omega Prototype Build for 5 days",
      impact: [
        "Omega Prototype Build risk: HIGH → MED",
        "Forecast ETA recovery: +3.5 days",
        "Helios slack remains positive at 22%",
      ],
      targets: ["critical-path", "critical-path:Prototype Build", "stat-onfloor", "activity"],
      targetLabels: ["Critical path", "Prototype Build row", "On-floor headcount", "Agent activity"],
      status: "pending",
    },
    {
      id: "dpdp-dpia",
      tone: "warning",
      title: "DPDP Act 2023 readiness gap",
      body: "Data Principal consent ledger missing for 2 employee onboarding flows.",
      source: "Inspector Liaison · 06:02 IST",
      confidence: 95,
      reasoning: [
        "DPIA template last reviewed 142 days ago",
        "2 onboarding flows lack explicit consent capture",
        "Notice of breach SOP not assigned to a DPO",
      ],
      suggestion: "Auto-generate DPIA, attach consent capture step, assign DPO to Priya Nair",
      impact: [
        "DPDP Act 2023: ✗ → ✓",
        "Compliance score: 94 → 98",
        "Open compliance items: 3 → 2",
      ],
      targets: ["compliance-gauge", "compliance-item:DPDP Act 2023", "stat-compliance", "activity"],
      targetLabels: ["Compliance health gauge", "DPDP Act 2023 item", "Open compliance KPI", "Agent activity"],
      status: "pending",
    },
    {
      id: "quiet-performer",
      tone: "ai",
      title: "Quiet performer detected",
      body: "Aarav Mehta — 96 on-time delivery, 0 escalations, low self-promotion.",
      source: "HR Vitality · 04:48 IST",
      confidence: 81,
      reasoning: [
        "Delivery score 96/100 across last 12 sprints",
        "Peer-recognition mentions: 14 (top decile)",
        "Self-promotion index in lowest quartile",
      ],
      suggestion: "Queue Q3 accelerator bonus (₹1.2L) and 1:1 with CPO",
      impact: [
        "Retention risk: MED → LOW",
        "Adds 1 entry to payroll variable run",
        "Performance feed updated",
      ],
      targets: ["stat-payroll", "activity"],
      targetLabels: ["Payroll KPI", "Agent activity"],
      status: "pending",
    },
    {
      id: "ot-cap",
      tone: "info",
      title: "Overtime nearing statutory cap",
      body: "8 operators projected to exceed 50h/quarter under OSH Code 2020.",
      source: "Attendance Engine · 07:21 IST",
      confidence: 92,
      reasoning: [
        "Quarter-to-date OT for 8 operators averages 46.2h",
        "Forecast end-of-quarter: 53.4h (cap 50h)",
        "Shift swap pool has 6 willing operators",
      ],
      suggestion: "Auto-rotate 8 operators into shift swap pool next 2 weeks",
      impact: [
        "Forecast OT lands at 47.8h (within cap)",
        "On-floor coverage maintained",
        "Adds 6 swap orders to roster",
      ],
      targets: ["stat-onfloor", "activity"],
      targetLabels: ["On-floor headcount", "Agent activity"],
      status: "pending",
    },
  ],
  selectedSignalId: null,
};

let state: State = JSON.parse(JSON.stringify(initial));
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function setState(updater: (s: State) => State) {
  state = updater(state);
  emit();
}

export const aiCeoStore = {
  getState: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  reset: () => {
    state = JSON.parse(JSON.stringify(initial));
    emit();
  },
  apply: (id: string) => {
    const sig = state.signals.find((s) => s.id === id);
    if (!sig || sig.status !== "pending") return;
    setState((s) => {
      const next: State = { ...s, signals: s.signals.map((x) => (x.id === id ? { ...x, status: "applied" } : x)) };
      switch (id) {
        case "omega-reallocate": {
          next.criticalPath = s.criticalPath.map((t) =>
            t.name === "Prototype Build" ? { ...t, risk: "med", pct: Math.min(100, t.pct + 6) } : t
          );
          next.stats = { ...s.stats, onFloor: s.stats.onFloor + 2, onFloorPct: Math.round(((s.stats.onFloor + 2) / s.stats.workforce) * 100) };
          next.activity = [{ id: `app-${id}`, t: "now", a: "Project Sentinel", m: "Reassigned 2 engineers Helios → Omega for 5 days" }, ...s.activity];
          break;
        }
        case "dpdp-dpia": {
          next.complianceItems = s.complianceItems.map((c) => (c.key === "DPDP Act 2023" ? { ...c, ok: true } : c));
          next.complianceScore = 98;
          next.stats = { ...s.stats, openCompliance: Math.max(0, s.stats.openCompliance - 1) };
          next.activity = [{ id: `app-${id}`, t: "now", a: "Inspector Liaison", m: "DPIA generated, DPO assigned, consent flow patched" }, ...s.activity];
          break;
        }
        case "quiet-performer": {
          next.activity = [{ id: `app-${id}`, t: "now", a: "Payroll Engine", m: "Queued Q3 accelerator bonus ₹1.2L for Aarav Mehta" }, ...s.activity];
          next.stats = { ...s.stats, payrollLakh: Math.round((s.stats.payrollLakh + 1.2) * 10) / 10 };
          break;
        }
        case "ot-cap": {
          next.activity = [{ id: `app-${id}`, t: "now", a: "Attendance Engine", m: "Rotated 8 operators into shift swap pool · OT forecast 47.8h" }, ...s.activity];
          break;
        }
      }
      return next;
    });
  },
  dismiss: (id: string) => {
    setState((s) => ({ ...s, signals: s.signals.map((x) => (x.id === id ? { ...x, status: "dismissed" } : x)) }));
  },
  selectSignal: (id: string | null) => {
    setState((s) => (s.selectedSignalId === id ? s : { ...s, selectedSignalId: id }));
  },
};

export function useAiCeo<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(
    aiCeoStore.subscribe,
    () => selector(aiCeoStore.getState()),
    () => selector(initial),
  );
}
