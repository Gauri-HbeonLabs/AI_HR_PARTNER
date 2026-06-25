// Shared project catalogue + kanban items used by both the Projects board
// and the AI CEO project review screen. Keeping this in one module so the
// AI CEO's review reflects the exact same projects the team is working on.

export type ProjectCard = {
  name: string;
  risk: number;
  owner: string;
  due: string;
  progress: number;
};

export type KanbanItem = {
  t: string;        // task title
  o: string;        // owner / pod
  risk: number;
  col: "Backlog" | "In Progress" | "Review" | "Shipped";
  project?: string; // best-effort project mapping
};

export const projects: ProjectCard[] = [
  { name: "Project Omega · V2", risk: 78, owner: "Mfg + QA", due: "12 Oct", progress: 62 },
  { name: "Helios CRM rollout", risk: 24, owner: "Sales Ops", due: "30 Nov", progress: 41 },
  { name: "Plant 2 ERP migration", risk: 52, owner: "IT", due: "15 Dec", progress: 28 },
  { name: "DPDP audit readiness", risk: 18, owner: "Compliance", due: "01 Jan", progress: 74 },
];

export const kanban: KanbanItem[] = [
  { t: "Compile vendor RFQs", o: "Procurement", risk: 12, col: "Backlog", project: "Plant 2 ERP migration" },
  { t: "Define Omega-V3 spec", o: "Product", risk: 22, col: "Backlog", project: "Project Omega · V2" },
  { t: "Prototype build", o: "Mfg Wing", risk: 78, col: "In Progress", project: "Project Omega · V2" },
  { t: "QA bug bash", o: "QA Pod", risk: 41, col: "In Progress", project: "Project Omega · V2" },
  { t: "ECR v2.0 validation", o: "Payroll", risk: 8, col: "In Progress", project: "DPDP audit readiness" },
  { t: "Industrial design v4", o: "K. Iyer", risk: 18, col: "Review", project: "Project Omega · V2" },
  { t: "Pilot shipment plan", o: "Logistics", risk: 0, col: "Shipped", project: "Project Omega · V2" },
  { t: "Recruitment Q3 cohort", o: "HR", risk: 0, col: "Shipped", project: "Helios CRM rollout" },
];

export type Blocker = {
  kind: "high_risk" | "stale_open" | "needs_review" | "rejected_rework" | "no_progress";
  summary: string;
  detail: string;
  severity: "high" | "med" | "low";
  suggestedTitle: string;
  suggestedBrief: string;
  suggestedAssignee: "ai" | "human";
};
