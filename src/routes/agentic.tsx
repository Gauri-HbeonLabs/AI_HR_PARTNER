import { createFileRoute, Outlet, Link, useRouterState } from "@tanstack/react-router";
import { Bot, FolderKanban } from "lucide-react";

export const Route = createFileRoute("/agentic")({
  component: AgenticLayout,
});

function AgenticLayout() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const tabs = [
    { to: "/agentic", label: "Workforce", icon: Bot, match: (p: string) => p === "/agentic" || p === "/agentic/" },
    { to: "/agentic/projects", label: "Project board", icon: FolderKanban, match: (p: string) => p.startsWith("/agentic/projects") },
  ] as const;
  return (
    <div className="space-y-4">
      <nav className="flex gap-1 border-b border-border">
        {tabs.map((t) => {
          const active = t.match(path);
          return (
            <Link
              key={t.to}
              to={t.to}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${
                active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </Link>
          );
        })}
      </nav>
      <Outlet />
    </div>
  );
}
