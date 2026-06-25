// Per-person KRA/KPI assignments for the org chart.
// Lightweight, self-contained demo data — separate from /goals page data.

export type PersonKpi = {
  name: string;
  metric: string;
  target: number;
  actual: number;
  unit: string;
  weight: number; // % within KRA
  lowerBetter?: boolean;
};

export type PersonKra = {
  title: string;
  weight: number; // % of scorecard
  kpis: PersonKpi[];
};

export type PersonScorecard = {
  responsibilities: string[];
  kras: PersonKra[];
};

const seedOrgGoals: Record<string, PersonScorecard> = {
  e1: {
    responsibilities: [
      "Set company strategy & FY26 OKRs",
      "Capital allocation & board reporting",
      "Executive hiring and culture",
    ],
    kras: [
      { title: "Profitable growth", weight: 50, kpis: [
        { name: "ARR growth", metric: "YoY ARR", target: 35, actual: 31, unit: "%", weight: 60 },
        { name: "Gross margin", metric: "Blended GM", target: 70, actual: 71.4, unit: "%", weight: 40 },
      ]},
      { title: "Org health", weight: 50, kpis: [
        { name: "eNPS", metric: "Employee NPS", target: 45, actual: 38, unit: "", weight: 100 },
      ]},
    ],
  },
  e2: {
    responsibilities: [
      "Run plant operations & supply chain",
      "Cost-to-serve reduction program",
      "Safety, quality and compliance",
    ],
    kras: [
      { title: "Operational excellence", weight: 60, kpis: [
        { name: "OEE", metric: "Overall equipment effectiveness", target: 85, actual: 81, unit: "%", weight: 50 },
        { name: "First-pass yield", metric: "Right-first-time", target: 96, actual: 94.2, unit: "%", weight: 50 },
      ]},
      { title: "Safety", weight: 40, kpis: [
        { name: "LTIFR", metric: "Lost-time injury rate", target: 0.5, actual: 0.7, unit: "", weight: 100, lowerBetter: true },
      ]},
    ],
  },
  e3: {
    responsibilities: [
      "Own quota & pipeline across regions",
      "GTM strategy and pricing",
      "Customer expansion and NRR",
    ],
    kras: [
      { title: "Revenue attainment", weight: 60, kpis: [
        { name: "Bookings", metric: "Net new bookings", target: 100, actual: 92, unit: "%", weight: 60 },
        { name: "Win rate", metric: "Closed-won / closed", target: 28, actual: 31, unit: "%", weight: 40 },
      ]},
      { title: "Net retention", weight: 40, kpis: [
        { name: "NRR", metric: "Net revenue retention", target: 118, actual: 112, unit: "%", weight: 100 },
      ]},
    ],
  },
  e4: {
    responsibilities: [
      "Platform reliability and architecture",
      "Engineering hiring and standards",
      "Roadmap delivery vs commitments",
    ],
    kras: [
      { title: "Service reliability", weight: 60, kpis: [
        { name: "Uptime", metric: "Production SLO", target: 99.95, actual: 99.97, unit: "%", weight: 60 },
        { name: "MTTR", metric: "Mean time to recover", target: 30, actual: 24, unit: "min", weight: 40, lowerBetter: true },
      ]},
      { title: "Delivery", weight: 40, kpis: [
        { name: "Roadmap on-time", metric: "Quarterly commits shipped", target: 90, actual: 84, unit: "%", weight: 100 },
      ]},
    ],
  },
  e5: {
    responsibilities: [
      "Talent acquisition and retention",
      "Compensation, benefits, payroll",
      "Compliance and labour relations",
    ],
    kras: [
      { title: "Talent", weight: 60, kpis: [
        { name: "Time-to-hire", metric: "Days from req → offer", target: 30, actual: 36, unit: "d", weight: 50, lowerBetter: true },
        { name: "Regrettable attrition", metric: "12m rolling", target: 6, actual: 7.8, unit: "%", weight: 50, lowerBetter: true },
      ]},
      { title: "Engagement", weight: 40, kpis: [
        { name: "eNPS", metric: "Employee NPS", target: 45, actual: 38, unit: "", weight: 100 },
      ]},
    ],
  },
  e6: {
    responsibilities: [
      "Daily plant throughput targets",
      "Shift scheduling and supervision",
      "Preventive maintenance compliance",
    ],
    kras: [
      { title: "Throughput", weight: 70, kpis: [
        { name: "Units/shift", metric: "Avg units per shift", target: 1200, actual: 1145, unit: "", weight: 60 },
        { name: "Downtime", metric: "Unplanned downtime", target: 4, actual: 5.6, unit: "%", weight: 40, lowerBetter: true },
      ]},
      { title: "Safety", weight: 30, kpis: [
        { name: "Near-misses logged", metric: "Per 100 shifts", target: 8, actual: 9, unit: "", weight: 100 },
      ]},
    ],
  },
  e7: {
    responsibilities: [
      "QA gate definition and audits",
      "Customer complaint root-cause",
      "Supplier quality scorecards",
    ],
    kras: [
      { title: "Outgoing quality", weight: 60, kpis: [
        { name: "Defect PPM", metric: "Field defects per million", target: 250, actual: 312, unit: "", weight: 100, lowerBetter: true },
      ]},
      { title: "Supplier quality", weight: 40, kpis: [
        { name: "Incoming yield", metric: "Accepted on first inspection", target: 98, actual: 96.4, unit: "%", weight: 100 },
      ]},
    ],
  },
  e8: {
    responsibilities: [
      "West region sales quota",
      "Coach AEs and forecast accuracy",
      "Strategic account growth",
    ],
    kras: [
      { title: "Quota attainment", weight: 70, kpis: [
        { name: "Bookings", metric: "Quota %", target: 100, actual: 108, unit: "%", weight: 70 },
        { name: "Forecast accuracy", metric: "Plan vs actual", target: 90, actual: 86, unit: "%", weight: 30 },
      ]},
      { title: "Pipeline", weight: 30, kpis: [
        { name: "Coverage", metric: "Pipeline / quota", target: 4, actual: 3.5, unit: "x", weight: 100 },
      ]},
    ],
  },
  e9: {
    responsibilities: [
      "South region sales quota",
      "Channel partner enablement",
      "New logo acquisition",
    ],
    kras: [
      { title: "Quota attainment", weight: 70, kpis: [
        { name: "Bookings", metric: "Quota %", target: 100, actual: 96, unit: "%", weight: 100 },
      ]},
      { title: "New logos", weight: 30, kpis: [
        { name: "Logos won", metric: "Quarterly logos", target: 12, actual: 10, unit: "", weight: 100 },
      ]},
    ],
  },
  e10: {
    responsibilities: [
      "Platform team delivery",
      "Code quality and on-call health",
      "Mentor senior engineers",
    ],
    kras: [
      { title: "Delivery", weight: 50, kpis: [
        { name: "Cycle time", metric: "PR open → merge", target: 36, actual: 42, unit: "h", weight: 60, lowerBetter: true },
        { name: "Escaped defects", metric: "Bugs found in prod", target: 3, actual: 4, unit: "/mo", weight: 40, lowerBetter: true },
      ]},
      { title: "Reliability", weight: 50, kpis: [
        { name: "SLO adherence", metric: "Service SLOs met", target: 100, actual: 97, unit: "%", weight: 100 },
      ]},
    ],
  },
  e11: {
    responsibilities: [
      "Design system stewardship",
      "Coach product designers",
      "Discovery research cadence",
    ],
    kras: [
      { title: "Design quality", weight: 60, kpis: [
        { name: "DS adoption", metric: "Tokenised components", target: 90, actual: 82, unit: "%", weight: 100 },
      ]},
      { title: "Research", weight: 40, kpis: [
        { name: "Studies/quarter", metric: "Discovery sessions", target: 8, actual: 7, unit: "", weight: 100 },
      ]},
    ],
  },
  e12: {
    responsibilities: [
      "Line supervision shift B",
      "Operator training and safety briefs",
      "Daily production reporting",
    ],
    kras: [
      { title: "Shift output", weight: 100, kpis: [
        { name: "Plan adherence", metric: "Actual / planned units", target: 98, actual: 95, unit: "%", weight: 60 },
        { name: "Scrap rate", metric: "Scrap / produced", target: 2, actual: 2.6, unit: "%", weight: 40, lowerBetter: true },
      ]},
    ],
  },
  e13: {
    responsibilities: [
      "Mid-market accounts · West",
      "Outbound prospecting",
      "Demo to close ownership",
    ],
    kras: [
      { title: "Quota", weight: 100, kpis: [
        { name: "Bookings", metric: "Quota %", target: 100, actual: 112, unit: "%", weight: 70 },
        { name: "Activity", metric: "Meetings/week", target: 10, actual: 11, unit: "", weight: 30 },
      ]},
    ],
  },
  e14: {
    responsibilities: [
      "Enterprise accounts · West",
      "Multi-stakeholder deal cycles",
      "RFP responses",
    ],
    kras: [
      { title: "Quota", weight: 100, kpis: [
        { name: "Bookings", metric: "Quota %", target: 100, actual: 88, unit: "%", weight: 70 },
        { name: "Pipeline coverage", metric: "Pipeline / quota", target: 4, actual: 3.1, unit: "x", weight: 30 },
      ]},
    ],
  },
  e15: {
    responsibilities: [
      "Own auth and billing services",
      "Mentor SWE II engineers",
      "Lead incident response rota",
    ],
    kras: [
      { title: "Engineering", weight: 100, kpis: [
        { name: "PR throughput", metric: "Merged PRs/week", target: 6, actual: 7, unit: "", weight: 50 },
        { name: "Incident MTTR", metric: "Owned services", target: 25, actual: 28, unit: "min", weight: 50, lowerBetter: true },
      ]},
    ],
  },
  e16: {
    responsibilities: [
      "Feature delivery in platform team",
      "Test coverage on new code",
      "Documentation upkeep",
    ],
    kras: [
      { title: "Engineering", weight: 100, kpis: [
        { name: "Cycle time", metric: "PR open → merge", target: 48, actual: 52, unit: "h", weight: 60, lowerBetter: true },
        { name: "Test coverage", metric: "New code coverage", target: 80, actual: 84, unit: "%", weight: 40 },
      ]},
    ],
  },
  e17: {
    responsibilities: [
      "End-to-end product flows",
      "Usability testing for new features",
      "Contribute to design system",
    ],
    kras: [
      { title: "Design", weight: 100, kpis: [
        { name: "Specs delivered", metric: "On-time spec delivery", target: 95, actual: 90, unit: "%", weight: 60 },
        { name: "Usability score", metric: "SUS post-launch", target: 80, actual: 78, unit: "", weight: 40 },
      ]},
    ],
  },
};

// ---- Mutable store with localStorage persistence + subscribers ----

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "oncloud:org-goals:v1";

function loadOverrides(): Record<string, PersonScorecard> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}"); } catch { return {}; }
}

let overrides: Record<string, PersonScorecard> = loadOverrides();
const listeners = new Set<() => void>();

function emit() {
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides)); } catch { /* ignore */ }
  }
  for (const l of listeners) l();
}

export function getScorecard(id: string): PersonScorecard | undefined {
  return overrides[id] ?? seedOrgGoals[id];
}

export function setScorecard(id: string, sc: PersonScorecard) {
  overrides = { ...overrides, [id]: sc };
  emit();
}

export function resetScorecard(id: string) {
  if (!(id in overrides)) return;
  const next = { ...overrides };
  delete next[id];
  overrides = next;
  emit();
}

export function isOverridden(id: string) {
  return id in overrides;
}

export function useScorecard(id: string): PersonScorecard | undefined {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => getScorecard(id),
    () => seedOrgGoals[id],
  );
}

export function attainment(k: PersonKpi) {
  const r = k.lowerBetter ? k.target / Math.max(k.actual, 0.0001) : k.actual / k.target;
  return Math.max(0, Math.min(1.5, r));
}

export function kraScore(kra: PersonKra) {
  const w = kra.kpis.reduce((s, k) => s + k.weight, 0) || 1;
  return kra.kpis.reduce((s, k) => s + attainment(k) * k.weight, 0) / w;
}

export function scorecardScore(s: PersonScorecard) {
  const w = s.kras.reduce((a, k) => a + k.weight, 0) || 1;
  return s.kras.reduce((a, k) => a + kraScore(k) * k.weight, 0) / w;
}

export function statusOf(att: number): { label: string; tone: "success" | "warning" | "destructive" | "ai" } {
  if (att >= 1.05) return { label: "Exceeding", tone: "ai" };
  if (att >= 0.9) return { label: "On track", tone: "success" };
  if (att >= 0.75) return { label: "At risk", tone: "warning" };
  return { label: "Off track", tone: "destructive" };
}
