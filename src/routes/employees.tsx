import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Search, UserPlus, Mail, Phone } from "lucide-react";
import { useAllEmployees } from "@/lib/employees";

export const Route = createFileRoute("/employees")({
  head: () => ({ meta: [{ title: "Employees · OnCloud HCM" }, { name: "description", content: "Master data for all employees." }] }),
  component: Emp,
});

function Emp() {
  const list = useAllEmployees();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const filters = ["All", "Manufacturing", "Engineering", "Sales", "HR", "Design"];
  const filtered = useMemo(() => {
    return list.filter((e) => {
      const matchesFilter = filter === "All" || e.dept === filter;
      const q = query.trim().toLowerCase();
      const matchesQuery = !q || e.n.toLowerCase().includes(q) || e.id.toLowerCase().includes(q) || e.dept.toLowerCase().includes(q) || e.role.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [list, query, filter]);
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Master data"
        title="Employees"
        description="248 active records · Single source of truth across attendance, payroll, and projects."
        actions={
          <button onClick={() => toast("Onboarding wizard — opens employee intake")} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-sm font-medium text-white shadow-glow">
            <UserPlus className="h-4 w-4" /> Onboard
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, ID, department…" className="h-9 w-72 rounded-md border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-ring" />
        </div>
        {filters.map((t) => (
          <button key={t} onClick={() => setFilter(t)} className={`h-8 rounded-full px-3 text-xs font-medium ${filter === t ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>{t}</button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">{filtered.length} shown</span>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((e) => (
          <Link
            key={e.id}
            to="/employees/$id"
            params={{ id: e.id }}
            className="group block rounded-2xl border border-border bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:border-ai/40 hover:shadow-glow"
          >
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-full bg-gradient-ai" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <h3 className="truncate font-medium">{e.n}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${e.status === "Active" ? "bg-success/15 text-success-foreground" : "bg-warning/20 text-warning-foreground"}`}>{e.status}</span>
                </div>
                <div className="text-sm text-muted-foreground">{e.role}</div>
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-mono">{e.id}</span><span>·</span>
                  <span>{e.dept}</span><span>·</span>
                  <span>{e.loc}</span>
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-xs">
              <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-muted-foreground"><Mail className="h-3 w-3" />Message</span>
              <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-muted-foreground"><Phone className="h-3 w-3" />Call</span>
              <span className="ml-auto text-ai group-hover:underline">View profile →</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
