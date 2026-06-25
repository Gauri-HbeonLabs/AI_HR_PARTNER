import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard, Users, Clock, Wallet, CalendarDays,
  TrendingUp, FolderKanban, ShieldCheck, Sparkles, Inbox, UserCircle2, UserCog, User, UsersRound,
  Target, Network, KeyRound, Bot, BellRing, Brain, ClipboardList,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarFooter,
} from "@/components/ui/sidebar";
import { setCurrentActor, useCurrentActor, useEnabledActors } from "@/lib/currentActor";

const main = [
  { title: "AI CEO", url: "/", icon: Sparkles },
  { title: "AI Assistant", url: "/chat", icon: Bot },
  { title: "Action Center", url: "/action-center", icon: Inbox },
  { title: "AI CEO Review", url: "/ai-ceo-review", icon: Brain },
  { title: "Agentic AI", url: "/agentic", icon: Bot },
  { title: "My Portal (ESS)", url: "/ess", icon: User },
  { title: "Team (MSS)", url: "/mss", icon: UsersRound },
  { title: "Employees", url: "/employees", icon: Users },
  { title: "ESS Credentials", url: "/ess-credentials", icon: KeyRound },
  { title: "Org structure", url: "/org", icon: Network },
  { title: "Attendance", url: "/attendance", icon: Clock },
  { title: "Payroll", url: "/payroll", icon: Wallet },
  { title: "Leave", url: "/leave", icon: CalendarDays },
  { title: "KRA & KPI", url: "/goals", icon: Target },
  { title: "Performance", url: "/performance", icon: TrendingUp },
  { title: "Status Reports", url: "/status-reports", icon: ClipboardList },
  { title: "Auto DSR", url: "/auto-dsr", icon: Clock },
  { title: "Projects", url: "/projects", icon: FolderKanban },
  { title: "Compliance", url: "/compliance", icon: ShieldCheck },
  { title: "Actors", url: "/actors", icon: UserCog },
  { title: "Contact preferences", url: "/contact-preferences", icon: BellRing },
];

export function AppSidebar() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const actor = useCurrentActor();
  const enabledActors = useEnabledActors();
  return (
    <Sidebar collapsible="icon" className="border-r-0">
      <SidebarHeader className="bg-gradient-sidebar">
        <div className="flex items-center gap-2.5 px-2 py-3">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-ai shadow-glow">
            <LayoutDashboard className="h-4.5 w-4.5 text-white" />
          </div>
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="font-display text-base font-semibold text-sidebar-foreground">OnCloud</span>
            <span className="text-[10px] uppercase tracking-widest text-sidebar-foreground/60">HCM · AI CEO</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent className="bg-gradient-sidebar">
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/50">Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {main.map((item) => {
                const active = path === item.url;
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton asChild isActive={active}
                      className="data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:shadow-[inset_2px_0_0_var(--sidebar-ring)] text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground">
                      <Link to={item.url}>
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="bg-gradient-sidebar">
        <div className="m-1 space-y-2 rounded-lg border border-sidebar-border/50 bg-sidebar-accent/40 p-3 group-data-[collapsible=icon]:hidden">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-ai text-[11px] font-semibold text-white">
              {actor.initials}
            </div>
            <div className="min-w-0 text-xs">
              <div className="truncate font-medium text-sidebar-foreground">{actor.name}</div>
              <div className="truncate text-sidebar-foreground/60">{actor.role}</div>
            </div>
          </div>
          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-sidebar-foreground/50">
              <UserCircle2 className="h-3 w-3" /> Acting as
            </span>
            <select
              value={actor.id}
              onChange={(e) => setCurrentActor(e.target.value)}
              className="h-8 w-full rounded-md border border-sidebar-border/50 bg-sidebar/60 px-2 text-xs text-sidebar-foreground outline-none focus:border-sidebar-ring"
              aria-label="Change current actor"
            >
              {enabledActors.map((a) => (
                <option key={a.id} value={a.id}>{a.name} — {a.role}</option>
              ))}
            </select>
          </label>
          <div className="text-[10px] leading-tight text-sidebar-foreground/50">
            Audit log entries will be attributed to this user.
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
