import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Network, Users, ChevronDown, ChevronRight, UserPlus, Search, Crown, Building2, Target, ListChecks, Gauge, Pencil, Plus, Trash2, RotateCcw, Save, X } from "lucide-react";
import { useScorecard, setScorecard, resetScorecard, isOverridden, attainment, kraScore, scorecardScore, statusOf, type PersonScorecard, type PersonKra, type PersonKpi } from "@/lib/orgGoals";

export const Route = createFileRoute("/org")({
  head: () => ({
    meta: [
      { title: "Org Structure · OnCloud HCM" },
      { name: "description", content: "Reporting hierarchy, span of control, and dotted-line relationships across the org." },
    ],
  }),
  component: Org,
});

// ---- Demo data: reporting hierarchy ----

type Person = {
  id: string;
  name: string;
  title: string;
  dept: string;
  location: string;
  managerId: string | null;
  level: number;
  initials: string;
  tone: "ai" | "success" | "warning" | "muted";
};

const people: Person[] = [
  { id: "e1",  name: "Anita Rao",        title: "Chief Executive Officer",   dept: "Executive",     location: "Bengaluru", managerId: null, level: 1, initials: "AR", tone: "ai" },
  { id: "e2",  name: "Vikram Singh",     title: "Chief Operating Officer",   dept: "Operations",    location: "Pune",      managerId: "e1", level: 2, initials: "VS", tone: "success" },
  { id: "e3",  name: "Diya Kapoor",      title: "Chief Revenue Officer",     dept: "Revenue",       location: "Mumbai",    managerId: "e1", level: 2, initials: "DK", tone: "warning" },
  { id: "e4",  name: "Sanjay Iyer",      title: "Chief Technology Officer",  dept: "Technology",    location: "Bengaluru", managerId: "e1", level: 2, initials: "SI", tone: "ai" },
  { id: "e5",  name: "Priya Nair",       title: "Chief People Officer",      dept: "People",        location: "Bengaluru", managerId: "e1", level: 2, initials: "PN", tone: "muted" },

  { id: "e6",  name: "Mohammed Aslam",   title: "Plant Supervisor",          dept: "Manufacturing", location: "Pune",      managerId: "e2", level: 3, initials: "MA", tone: "success" },
  { id: "e7",  name: "Anjali Reddy",     title: "Quality Lead",              dept: "Quality",       location: "Pune",      managerId: "e2", level: 3, initials: "AR", tone: "success" },

  { id: "e8",  name: "Rahul Sharma",     title: "Sales Manager · West",      dept: "Sales",         location: "Mumbai",    managerId: "e3", level: 3, initials: "RS", tone: "warning" },
  { id: "e9",  name: "Sneha Iyer",       title: "Sales Manager · South",     dept: "Sales",         location: "Bengaluru", managerId: "e3", level: 3, initials: "SI", tone: "warning" },

  { id: "e10", name: "Aarav Mehta",      title: "Lead Engineer · Platform",  dept: "Engineering",   location: "Bengaluru", managerId: "e4", level: 3, initials: "AM", tone: "ai" },
  { id: "e11", name: "Meera Shah",       title: "Design Manager",            dept: "Design",        location: "Bengaluru", managerId: "e4", level: 3, initials: "MS", tone: "ai" },

  { id: "e12", name: "Rohan Bose",       title: "Production Supervisor",     dept: "Manufacturing", location: "Pune",      managerId: "e6", level: 4, initials: "RB", tone: "success" },
  { id: "e13", name: "Kiran Joshi",      title: "Account Executive",         dept: "Sales",         location: "Mumbai",    managerId: "e8", level: 4, initials: "KJ", tone: "warning" },
  { id: "e14", name: "Neha Kulkarni",    title: "Account Executive",         dept: "Sales",         location: "Mumbai",    managerId: "e8", level: 4, initials: "NK", tone: "warning" },
  { id: "e15", name: "Arjun Kapoor",     title: "Senior SWE",                dept: "Engineering",   location: "Bengaluru", managerId: "e10", level: 4, initials: "AK", tone: "ai" },
  { id: "e16", name: "Pooja Mishra",     title: "SWE II",                    dept: "Engineering",   location: "Remote",    managerId: "e10", level: 4, initials: "PM", tone: "ai" },
  { id: "e17", name: "Ishaan Verma",     title: "Product Designer",          dept: "Design",        location: "Bengaluru", managerId: "e11", level: 4, initials: "IV", tone: "ai" },
];

function childrenOf(id: string) {
  return people.filter((p) => p.managerId === id);
}

function descendantCount(id: string): number {
  const direct = childrenOf(id);
  return direct.length + direct.reduce((s, c) => s + descendantCount(c.id), 0);
}

function pathTo(id: string): Person[] {
  const out: Person[] = [];
  let cur = people.find((p) => p.id === id) ?? null;
  while (cur) {
    out.unshift(cur);
    cur = cur.managerId ? people.find((p) => p.id === cur!.managerId) ?? null : null;
  }
  return out;
}

function Org() {
  const ceo = people.find((p) => p.managerId === null)!;
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const s = new Set<string>();
    // expand top two levels by default
    people.filter((p) => p.level <= 2).forEach((p) => s.add(p.id));
    return s;
  });
  const [selectedId, setSelectedId] = useState<string>(ceo.id);
  const [query, setQuery] = useState("");

  const totals = useMemo(() => {
    const byDept: Record<string, number> = {};
    people.forEach((p) => { byDept[p.dept] = (byDept[p.dept] ?? 0) + 1; });
    const managers = people.filter((p) => childrenOf(p.id).length > 0).length;
    const ic = people.length - managers;
    const avgSpan =
      managers === 0
        ? 0
        : people.filter((p) => childrenOf(p.id).length > 0)
            .reduce((s, p) => s + childrenOf(p.id).length, 0) / managers;
    return { headcount: people.length, managers, ic, avgSpan, depts: byDept };
  }, []);

  const filteredHighlights = useMemo(() => {
    if (!query.trim()) return new Set<string>();
    const q = query.toLowerCase();
    return new Set(
      people
        .filter((p) => p.name.toLowerCase().includes(q) || p.title.toLowerCase().includes(q) || p.dept.toLowerCase().includes(q))
        .map((p) => p.id),
    );
  }, [query]);

  const selected = people.find((p) => p.id === selectedId)!;
  const reports = childrenOf(selectedId);
  const breadcrumb = pathTo(selectedId);

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Reporting hierarchy"
        title="Organization structure"
        description="Visualize chains of command, span of control, and how teams ladder up to the executive office."
        actions={
          <button onClick={() => toast("Open position drafted — assign hiring manager to publish")} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground">
            <UserPlus className="h-4 w-4" /> Add position
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total headcount" value={`${totals.headcount}`} icon={<Users className="h-5 w-5" />} accent="ai" />
        <StatCard label="People managers" value={`${totals.managers}`} icon={<Crown className="h-5 w-5" />} accent="success" footer={`${totals.ic} ICs`} />
        <StatCard label="Avg span of control" value={totals.avgSpan.toFixed(1)} icon={<Network className="h-5 w-5" />} accent="warning" footer="Direct reports / manager" />
        <StatCard label="Departments" value={`${Object.keys(totals.depts).length}`} icon={<Building2 className="h-5 w-5" />} footer="Active business units" />
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Tree */}
        <div className="rounded-2xl border border-border bg-card shadow-card lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-4">
            <div>
              <h3 className="font-display text-lg font-semibold">Reporting tree</h3>
              <p className="text-xs text-muted-foreground">Click a node to inspect; expand chevrons to walk the chain.</p>
            </div>
            <label className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find name, role, dept"
                className="h-8 w-56 rounded-md border border-border bg-card pl-7 pr-2 text-xs outline-none focus:border-ai/50"
              />
            </label>
          </div>
          <div className="p-4">
            <TreeNode
              person={ceo}
              expanded={expanded}
              onToggle={toggle}
              onSelect={setSelectedId}
              selectedId={selectedId}
              highlights={filteredHighlights}
            />
          </div>
        </div>

        {/* Inspector */}
        <div className="rounded-2xl border border-border bg-card shadow-card lg:col-span-2">
          <div className="border-b border-border px-6 py-4">
            <h3 className="font-display text-lg font-semibold">Position inspector</h3>
            <p className="text-xs text-muted-foreground">Reporting line and span at a glance.</p>
          </div>
          <div className="space-y-5 p-6">
            <div className="flex items-center gap-3">
              <Avatar p={selected} size="lg" />
              <div className="min-w-0">
                <div className="font-display text-lg font-semibold">{selected.name}</div>
                <div className="text-sm text-muted-foreground">{selected.title}</div>
                <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">{selected.dept}</span>
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">{selected.location}</span>
                  <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-muted-foreground">L{selected.level}</span>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Reports to</div>
              <div className="flex flex-wrap items-center gap-1 text-xs">
                {breadcrumb.map((p, i) => (
                  <span key={p.id} className="flex items-center gap-1">
                    <button
                      onClick={() => setSelectedId(p.id)}
                      className={`rounded px-1.5 py-0.5 ${p.id === selectedId ? "bg-ai/15 text-ai" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
                    >
                      {p.name}
                    </button>
                    {i < breadcrumb.length - 1 && <ChevronRight className="h-3 w-3 text-muted-foreground" />}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>Direct reports</span>
                <span className="font-mono text-muted-foreground">
                  {reports.length} direct · {descendantCount(selected.id)} total
                </span>
              </div>
              {reports.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                  Individual contributor — no direct reports.
                </div>
              ) : (
                <ul className="space-y-2">
                  {reports.map((r) => (
                    <li key={r.id}>
                      <button
                        onClick={() => setSelectedId(r.id)}
                        className="flex w-full items-center gap-3 rounded-lg border border-border p-2 text-left hover:border-ai/30 hover:bg-secondary/40"
                      >
                        <Avatar p={r} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{r.name}</div>
                          <div className="truncate text-[11px] text-muted-foreground">{r.title}</div>
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {childrenOf(r.id).length > 0 ? `${childrenOf(r.id).length}↓` : "IC"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Scorecard personId={selected.id} />
          </div>
        </div>
      </div>

      {/* Department roster */}
      <div className="rounded-2xl border border-border bg-card shadow-card">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h3 className="font-display text-lg font-semibold">Headcount by department</h3>
          <span className="text-xs text-muted-foreground">Used by KRA cascade & cost allocations</span>
        </div>
        <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(totals.depts).sort((a, b) => b[1] - a[1]).map(([dept, n]) => (
            <div key={dept} className="rounded-xl border border-border p-3">
              <div className="text-xs text-muted-foreground">{dept}</div>
              <div className="mt-1 font-display text-2xl font-semibold tabular-nums">{n}</div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div className="h-full bg-gradient-ai" style={{ width: `${(n / totals.headcount) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---- Tree ----

function TreeNode({
  person,
  expanded,
  onToggle,
  onSelect,
  selectedId,
  highlights,
}: {
  person: Person;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  selectedId: string;
  highlights: Set<string>;
}) {
  const reports = childrenOf(person.id);
  const isOpen = expanded.has(person.id);
  const isSelected = selectedId === person.id;
  const isHit = highlights.has(person.id);
  const dim = highlights.size > 0 && !isHit;

  return (
    <div className="space-y-1">
      <div
        className={`group flex items-center gap-2 rounded-lg border p-2 transition ${
          isSelected ? "border-ai/50 bg-ai/5 shadow-glow" : "border-transparent hover:border-border hover:bg-secondary/40"
        } ${dim ? "opacity-50" : ""} ${isHit ? "ring-1 ring-warning/60" : ""}`}
      >
        {reports.length > 0 ? (
          <button
            onClick={() => onToggle(person.id)}
            className="grid h-5 w-5 place-items-center rounded hover:bg-secondary"
            aria-label={isOpen ? "Collapse" : "Expand"}
          >
            {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        ) : (
          <span className="inline-block h-5 w-5" />
        )}
        <button onClick={() => onSelect(person.id)} className="flex flex-1 items-center gap-3 text-left">
          <Avatar p={person} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-medium">{person.name}</span>
              <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">L{person.level}</span>
            </div>
            <div className="truncate text-[11px] text-muted-foreground">{person.title} · {person.dept}</div>
          </div>
          <span className="hidden items-center gap-1.5 text-[10px] text-muted-foreground sm:inline-flex">
            <ScoreChip personId={person.id} />
            {reports.length > 0 ? `${reports.length} direct · ${descendantCount(person.id)} total` : "IC"}
          </span>
        </button>
      </div>
      {isOpen && reports.length > 0 && (
        <div className="ml-4 space-y-1 border-l border-border pl-3">
          {reports.map((c) => (
            <TreeNode
              key={c.id}
              person={c}
              expanded={expanded}
              onToggle={onToggle}
              onSelect={onSelect}
              selectedId={selectedId}
              highlights={highlights}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Avatar({ p, size }: { p: Person; size: "sm" | "lg" }) {
  const cls = size === "lg" ? "h-12 w-12 text-sm" : "h-8 w-8 text-[11px]";
  const bg =
    p.tone === "ai" ? "bg-gradient-ai text-white" :
    p.tone === "success" ? "bg-success/20 text-success-foreground" :
    p.tone === "warning" ? "bg-warning/25 text-warning-foreground" :
    "bg-secondary text-foreground";
  return (
    <div className={`grid shrink-0 place-items-center rounded-full font-semibold ${cls} ${bg}`}>
      {p.initials}
    </div>
  );
}

function toneClass(tone: "success" | "warning" | "destructive" | "ai") {
  switch (tone) {
    case "success": return "bg-success/15 text-success-foreground";
    case "warning": return "bg-warning/20 text-warning-foreground";
    case "destructive": return "bg-destructive/15 text-destructive";
    case "ai": return "bg-ai/15 text-ai";
  }
}

function ProgressBar({ value, tone }: { value: number; tone: "success" | "warning" | "destructive" | "ai" }) {
  const w = Math.min(100, Math.round(value * 100));
  const bg =
    tone === "success" ? "bg-success" :
    tone === "warning" ? "bg-warning" :
    tone === "destructive" ? "bg-destructive" :
    "bg-gradient-ai";
  return (
    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
      <div className={`h-full ${bg}`} style={{ width: `${w}%` }} />
    </div>
  );
}

function ScoreChip({ personId }: { personId: string }) {
  const sc = useScorecard(personId);
  if (!sc) return null;
  const score = scorecardScore(sc);
  const st = statusOf(score);
  return (
    <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${toneClass(st.tone)}`}>
      {Math.round(score * 100)}%
    </span>
  );
}

function emptyScorecard(): PersonScorecard {
  return { responsibilities: [], kras: [] };
}

function Scorecard({ personId }: { personId: string }) {
  const sc = useScorecard(personId);
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <ScorecardEditor
        personId={personId}
        initial={sc ?? emptyScorecard()}
        onClose={() => setEditing(false)}
      />
    );
  }

  const overridden = isOverridden(personId);

  if (!sc) {
    return (
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Scorecard</span>
          <button
            onClick={() => setEditing(true)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] font-medium hover:border-ai/40 hover:bg-secondary/40"
          >
            <Plus className="h-3 w-3" /> Create
          </button>
        </div>
        <div className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
          No KRAs assigned yet. Create a scorecard to define responsibilities, KRAs and KPIs.
        </div>
      </div>
    );
  }

  const score = scorecardScore(sc);
  const st = statusOf(score);
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span className="inline-flex items-center gap-1"><ListChecks className="h-3 w-3" /> Responsibilities</span>
          <div className="flex items-center gap-1">
            {overridden && (
              <button
                onClick={() => { if (confirm("Reset this scorecard to its seed values?")) resetScorecard(personId); }}
                className="inline-flex h-6 items-center gap-1 rounded border border-border bg-card px-1.5 text-[10px] font-medium normal-case tracking-normal text-muted-foreground hover:text-foreground"
                title="Reset to defaults"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
            <button
              onClick={() => setEditing(true)}
              className="inline-flex h-6 items-center gap-1 rounded border border-border bg-card px-1.5 text-[10px] font-medium normal-case tracking-normal hover:border-ai/40 hover:bg-secondary/40"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          </div>
        </div>
        <ul className="space-y-1 text-xs">
          {sc.responsibilities.map((r) => (
            <li key={r} className="flex items-start gap-2">
              <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Target className="h-3 w-3" /> KRAs & KPIs</span>
          <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${toneClass(st.tone)}`}>
            <Gauge className="mr-1 inline h-3 w-3" />
            {Math.round(score * 100)}% · {st.label}
          </span>
        </div>
        <div className="space-y-3">
          {sc.kras.map((kra) => {
            const ks = kraScore(kra);
            const kst = statusOf(ks);
            return (
              <div key={kra.title} className="rounded-lg border border-border">
                <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/30 px-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium">{kra.title}</div>
                    <div className="text-[10px] text-muted-foreground">weight {kra.weight}%</div>
                  </div>
                  <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${toneClass(kst.tone)}`}>
                    {Math.round(ks * 100)}%
                  </span>
                </div>
                <ul className="divide-y divide-border">
                  {kra.kpis.map((k) => {
                    const att = attainment(k);
                    const kpiSt = statusOf(att);
                    return (
                      <li key={k.name} className="px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium">
                              {k.name}
                              {k.lowerBetter && (
                                <span className="ml-1.5 rounded bg-secondary px-1 py-0.5 font-mono text-[9px] uppercase text-muted-foreground">lower-better</span>
                              )}
                            </div>
                            <div className="truncate text-[10px] text-muted-foreground">{k.metric}</div>
                          </div>
                          <div className="shrink-0 text-right font-mono text-[10px] tabular-nums text-muted-foreground">
                            <span className="text-foreground">{k.actual}{k.unit}</span> / {k.target}{k.unit}
                            <span className={`ml-2 rounded px-1 py-0.5 ${toneClass(kpiSt.tone)}`}>
                              {Math.round(att * 100)}%
                            </span>
                          </div>
                        </div>
                        <ProgressBar value={att} tone={kpiSt.tone} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---- Admin editor ----

function ScorecardEditor({
  personId,
  initial,
  onClose,
}: {
  personId: string;
  initial: PersonScorecard;
  onClose: () => void;
}) {
  // Deep clone so edits stay local until Save.
  const [draft, setDraft] = useState<PersonScorecard>(() => JSON.parse(JSON.stringify(initial)));

  function update(fn: (d: PersonScorecard) => void) {
    setDraft((prev) => {
      const next = JSON.parse(JSON.stringify(prev)) as PersonScorecard;
      fn(next);
      return next;
    });
  }

  const kraTotal = draft.kras.reduce((s, k) => s + (Number(k.weight) || 0), 0);

  function save() {
    // Light validation: titles required, kpi name required, weights numeric
    const cleaned: PersonScorecard = {
      responsibilities: draft.responsibilities.map((r) => r.trim()).filter(Boolean),
      kras: draft.kras
        .map((kra) => ({
          title: kra.title.trim(),
          weight: Math.max(0, Number(kra.weight) || 0),
          kpis: kra.kpis
            .map((k) => ({
              name: k.name.trim(),
              metric: k.metric.trim(),
              target: Number(k.target) || 0,
              actual: Number(k.actual) || 0,
              unit: k.unit ?? "",
              weight: Math.max(0, Number(k.weight) || 0),
              lowerBetter: !!k.lowerBetter,
            }))
            .filter((k) => k.name),
        }))
        .filter((k) => k.title),
    };
    setScorecard(personId, cleaned);
    onClose();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Edit scorecard</div>
        <div className="flex items-center gap-1">
          <button
            onClick={onClose}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] font-medium hover:bg-secondary/40"
          >
            <X className="h-3 w-3" /> Cancel
          </button>
          <button
            onClick={save}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-[11px] font-medium text-primary-foreground hover:opacity-90"
          >
            <Save className="h-3 w-3" /> Save
          </button>
        </div>
      </div>

      {/* Responsibilities */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span className="inline-flex items-center gap-1"><ListChecks className="h-3 w-3" /> Responsibilities</span>
          <button
            onClick={() => update((d) => { d.responsibilities.push(""); })}
            className="inline-flex h-6 items-center gap-1 rounded border border-border bg-card px-1.5 text-[10px] normal-case tracking-normal hover:bg-secondary/40"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>
        <ul className="space-y-1.5">
          {draft.responsibilities.map((r, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <input
                value={r}
                onChange={(e) => update((d) => { d.responsibilities[i] = e.target.value; })}
                placeholder="Describe a responsibility"
                className="h-7 flex-1 rounded-md border border-border bg-card px-2 text-xs outline-none focus:border-ai/50"
              />
              <button
                onClick={() => update((d) => { d.responsibilities.splice(i, 1); })}
                className="grid h-7 w-7 place-items-center rounded-md border border-border text-muted-foreground hover:border-destructive/40 hover:text-destructive"
                title="Remove"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* KRAs */}
      <div>
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Target className="h-3 w-3" /> KRAs · weights total {kraTotal}%</span>
          <button
            onClick={() => update((d) => { d.kras.push({ title: "New KRA", weight: 0, kpis: [] }); })}
            className="inline-flex h-6 items-center gap-1 rounded border border-border bg-card px-1.5 text-[10px] normal-case tracking-normal hover:bg-secondary/40"
          >
            <Plus className="h-3 w-3" /> Add KRA
          </button>
        </div>
        {kraTotal !== 100 && draft.kras.length > 0 && (
          <div className="mb-2 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-[10px] text-warning-foreground">
            KRA weights should sum to 100% (currently {kraTotal}%).
          </div>
        )}
        <div className="space-y-3">
          {draft.kras.map((kra, kIdx) => {
            const kpiTotal = kra.kpis.reduce((s, k) => s + (Number(k.weight) || 0), 0);
            return (
              <div key={kIdx} className="rounded-lg border border-border">
                <div className="grid grid-cols-12 items-center gap-2 border-b border-border bg-secondary/30 px-3 py-2">
                  <input
                    value={kra.title}
                    onChange={(e) => update((d) => { d.kras[kIdx].title = e.target.value; })}
                    placeholder="KRA title"
                    className="col-span-7 h-7 rounded-md border border-border bg-card px-2 text-xs font-medium outline-none focus:border-ai/50"
                  />
                  <label className="col-span-4 flex items-center gap-1 text-[10px] text-muted-foreground">
                    weight
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={kra.weight}
                      onChange={(e) => update((d) => { d.kras[kIdx].weight = Number(e.target.value); })}
                      className="h-7 w-full rounded-md border border-border bg-card px-2 font-mono text-xs tabular-nums outline-none focus:border-ai/50"
                    />
                    %
                  </label>
                  <button
                    onClick={() => update((d) => { d.kras.splice(kIdx, 1); })}
                    className="col-span-1 grid h-7 w-7 place-items-center justify-self-end rounded-md border border-border text-muted-foreground hover:border-destructive/40 hover:text-destructive"
                    title="Delete KRA"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                <div className="space-y-2 p-3">
                  {kpiTotal !== 100 && kra.kpis.length > 0 && (
                    <div className="rounded border border-warning/40 bg-warning/10 px-2 py-1 text-[10px] text-warning-foreground">
                      KPI weights should sum to 100% (currently {kpiTotal}%).
                    </div>
                  )}
                  {kra.kpis.map((k, pIdx) => (
                    <div key={pIdx} className="rounded-md border border-border p-2">
                      <div className="grid grid-cols-12 gap-2">
                        <input
                          value={k.name}
                          onChange={(e) => update((d) => { d.kras[kIdx].kpis[pIdx].name = e.target.value; })}
                          placeholder="KPI name"
                          className="col-span-6 h-7 rounded-md border border-border bg-card px-2 text-xs font-medium outline-none focus:border-ai/50"
                        />
                        <input
                          value={k.metric}
                          onChange={(e) => update((d) => { d.kras[kIdx].kpis[pIdx].metric = e.target.value; })}
                          placeholder="Metric description"
                          className="col-span-6 h-7 rounded-md border border-border bg-card px-2 text-xs outline-none focus:border-ai/50"
                        />
                      </div>
                      <div className="mt-2 grid grid-cols-12 items-center gap-2">
                        <label className="col-span-3 flex items-center gap-1 text-[10px] text-muted-foreground">
                          target
                          <input
                            type="number"
                            value={k.target}
                            onChange={(e) => update((d) => { d.kras[kIdx].kpis[pIdx].target = Number(e.target.value); })}
                            className="h-7 w-full rounded-md border border-border bg-card px-2 font-mono text-xs tabular-nums outline-none focus:border-ai/50"
                          />
                        </label>
                        <label className="col-span-3 flex items-center gap-1 text-[10px] text-muted-foreground">
                          actual
                          <input
                            type="number"
                            value={k.actual}
                            onChange={(e) => update((d) => { d.kras[kIdx].kpis[pIdx].actual = Number(e.target.value); })}
                            className="h-7 w-full rounded-md border border-border bg-card px-2 font-mono text-xs tabular-nums outline-none focus:border-ai/50"
                          />
                        </label>
                        <label className="col-span-2 flex items-center gap-1 text-[10px] text-muted-foreground">
                          unit
                          <input
                            value={k.unit}
                            onChange={(e) => update((d) => { d.kras[kIdx].kpis[pIdx].unit = e.target.value; })}
                            placeholder="% / d"
                            className="h-7 w-full rounded-md border border-border bg-card px-2 text-xs outline-none focus:border-ai/50"
                          />
                        </label>
                        <label className="col-span-2 flex items-center gap-1 text-[10px] text-muted-foreground">
                          weight
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={k.weight}
                            onChange={(e) => update((d) => { d.kras[kIdx].kpis[pIdx].weight = Number(e.target.value); })}
                            className="h-7 w-full rounded-md border border-border bg-card px-2 font-mono text-xs tabular-nums outline-none focus:border-ai/50"
                          />
                          %
                        </label>
                        <button
                          onClick={() => update((d) => { d.kras[kIdx].kpis.splice(pIdx, 1); })}
                          className="col-span-2 grid h-7 place-items-center justify-self-end rounded-md border border-border text-muted-foreground hover:border-destructive/40 hover:text-destructive"
                          title="Delete KPI"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <label className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={!!k.lowerBetter}
                          onChange={(e) => update((d) => { d.kras[kIdx].kpis[pIdx].lowerBetter = e.target.checked; })}
                          className="h-3 w-3 accent-primary"
                        />
                        Lower is better (e.g. churn, MTTR, defect rate)
                      </label>
                    </div>
                  ))}
                  <button
                    onClick={() => update((d) => { d.kras[kIdx].kpis.push({ name: "New KPI", metric: "", target: 100, actual: 0, unit: "", weight: 0 } as PersonKpi); })}
                    className="inline-flex h-7 w-full items-center justify-center gap-1 rounded-md border border-dashed border-border text-[11px] text-muted-foreground hover:border-ai/40 hover:text-foreground"
                  >
                    <Plus className="h-3 w-3" /> Add KPI
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

