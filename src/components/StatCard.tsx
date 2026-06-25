import { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatCard({
  label, value, delta, icon, accent = "default", footer,
}: {
  label: string; value: string; delta?: number; icon?: ReactNode; footer?: ReactNode;
  accent?: "default" | "ai" | "success" | "warning";
}) {
  const accentBg = {
    default: "bg-secondary text-secondary-foreground",
    ai: "bg-gradient-ai text-white",
    success: "bg-success/15 text-success-foreground",
    warning: "bg-warning/20 text-warning-foreground",
  }[accent];
  const positive = (delta ?? 0) >= 0;
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-glow">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className="mt-2 font-display text-3xl font-semibold text-foreground tabular-nums">{value}</div>
        </div>
        {icon && <div className={cn("grid h-10 w-10 place-items-center rounded-lg", accentBg)}>{icon}</div>}
      </div>
      <div className="mt-3 flex items-center justify-between text-xs">
        {typeof delta === "number" && (
          <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium",
            positive ? "bg-success/15 text-success-foreground" : "bg-destructive/10 text-destructive")}>
            {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {Math.abs(delta)}%
          </span>
        )}
        {footer && <span className="text-muted-foreground">{footer}</span>}
      </div>
    </div>
  );
}
