// Builds a role-scoped JSON-ish snapshot of the app's data for the AI assistant.
// All sources are localStorage-backed client stores; we read synchronously.

import type { Actor } from "./currentActor";
import { getAllEmployees } from "./employees";
import { projects, kanban } from "./projectsData";

export type RoleScope = "ceo" | "manager" | "employee";

export function classifyRole(actor: Actor): RoleScope {
  const role = actor.role.toLowerCase();
  if (
    role.includes("chief") ||
    role.includes("ceo") ||
    role.includes("autonomous") ||
    role.includes("hr business")
  ) {
    return "ceo";
  }
  if (role.includes("manager") || role.includes("lead") || role.includes("head")) {
    return "manager";
  }
  return "employee";
}

function safeInr(n: number) {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n); }
  catch { return `₹${Math.round(n)}`; }
}

// Find the employee record that most likely belongs to the current actor.
function findOwnEmployee(actor: Actor) {
  const emps = getAllEmployees();
  const nameLower = actor.name.toLowerCase();
  return emps.find((e) => e.n.toLowerCase() === nameLower)
    ?? emps.find((e) => nameLower.includes(e.n.toLowerCase().split(" ")[0]))
    ?? null;
}


export async function buildContextSnapshot(actor: Actor): Promise<string> {
  const scope = classifyRole(actor);
  const lines: string[] = [];

  lines.push(`Role scope: ${scope.toUpperCase()} (actor=${actor.name}, ${actor.role})`);
  lines.push(`Today: ${new Date().toISOString().slice(0, 10)}`);

  // Stores are mostly read directly via module state — access through their getters.
  const payroll = await import("./payrollStore");
  const leave = await import("./leaveStore");

  const emps = getAllEmployees();
  const ownEmp = findOwnEmployee(actor);

  // ---- Employees ----
  if (scope === "ceo") {
    lines.push(`\n## Employees (${emps.length})`);
    emps.slice(0, 40).forEach((e) => {
      lines.push(`- ${e.id} ${e.n} · ${e.role} · ${e.dept} · ${e.loc} · ${e.status} · CTC ${e.ctc ?? "—"}`);
    });
  } else if (scope === "manager") {
    const team = emps.filter((e) => e.dept && ownEmp && e.dept === ownEmp.dept);
    lines.push(`\n## My team (${team.length})`);
    team.forEach((e) => lines.push(`- ${e.id} ${e.n} · ${e.role} · ${e.status}`));
  } else if (ownEmp) {
    lines.push(`\n## Me`);
    lines.push(`- ${ownEmp.id} ${ownEmp.n} · ${ownEmp.role} · ${ownEmp.dept} · ${ownEmp.loc} · ${ownEmp.status} · joined ${ownEmp.joined ?? "—"} · CTC ${ownEmp.ctc ?? "—"}`);
  } else {
    lines.push(`\n## Me\n- (no matching employee record for ${actor.name})`);
  }

  // ---- Projects ----
  lines.push(`\n## Projects`);
  projects.forEach((p) => {
    lines.push(`- ${p.name} · owner ${p.owner} · due ${p.due} · progress ${p.progress}% · risk ${p.risk}`);
  });
  lines.push(`\n## Kanban (current sprint)`);
  kanban.forEach((k) => lines.push(`- [${k.col}] ${k.t} · owner ${k.o} · risk ${k.risk}${k.project ? ` · ${k.project}` : ""}`));

  // ---- Leaves ----
  try {
    const requests = (leave as any).useRequests ? null : null;
    // direct getter:
    const allRequests = (leave as any).requests ?? [];
    // Fallback: read via getBalance per employee for richer info.
    if (scope === "ceo") {
      lines.push(`\n## Leave requests (recent 30)`);
      const list = Array.isArray(allRequests) ? allRequests.slice(-30) : [];
      list.forEach((r: any) => {
        lines.push(`- ${r.id} · emp ${r.employeeId} · ${r.typeCode} · ${r.from}→${r.to} · ${r.days}d · ${r.status}`);
      });
    } else if (ownEmp) {
      lines.push(`\n## My leave balances`);
      const types = (leave as any).LEAVE_TYPES_DEFAULT ?? [];
      const tryTypes = types.length ? types : [{ code: "EL" }, { code: "CL" }, { code: "SL" }];
      tryTypes.forEach((t: any) => {
        try {
          const b = (leave as any).getBalance(ownEmp.id, t.code);
          if (b) lines.push(`- ${t.code}: entitled ${b.entitled}, used ${b.used}, available ${b.available}`);
        } catch { /* ignore */ }
      });
    }
  } catch (e) {
    lines.push(`\n## Leave: (unavailable)`);
  }

  // ---- Payroll ----
  try {
    if (scope === "ceo") {
      const runs = (payroll as any).PayrollAPI?.listRuns?.() ?? [];
      lines.push(`\n## Payroll runs (recent 6)`);
      runs.slice(-6).forEach((r: any) => {
        lines.push(`- ${r.cycle} · group ${r.payGroupId} · ${r.status} · headcount ${r.totals.headcount} · gross ${safeInr(r.totals.gross)} · net ${safeInr(r.totals.net)} · TDS ${safeInr(r.totals.tds)}`);
      });
    } else if (ownEmp) {
      const slips = (payroll as any).PayrollAPI?.payslipsFor?.(ownEmp.id) ?? [];
      lines.push(`\n## My payslips (recent 6)`);
      slips.slice(-6).forEach((s: any) => {
        lines.push(`- ${s.cycle} · gross ${safeInr(s.gross)} · deductions ${safeInr(s.totalDeductions)} · net ${safeInr(s.net)} · TDS ${safeInr(s.tds)}`);
      });
    }
  } catch {
    lines.push(`\n## Payroll: (unavailable)`);
  }

  // Cap context size to be safe with the model.
  const out = lines.join("\n");
  return out.length > 12000 ? out.slice(0, 12000) + "\n…[truncated]" : out;
}
