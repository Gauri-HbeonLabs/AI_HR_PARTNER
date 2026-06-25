import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import {
  CalendarDays, Clock, Wallet, FileText, Download, Plane, BadgeCheck,
  Receipt, IdCard, Smartphone, Pencil, ChevronRight, CircleDollarSign, Plus,
  ShieldCheck, Sparkles, AlertCircle, LogOut, Loader2, LogIn, MapPin, MapPinOff,
  ClipboardList, CheckCircle2,

} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ApiError, clearToken, essApi, getToken, isAuthenticated, requestGeo,
  type EmployeeDocument, type Payslip, type PunchEvent, type PunchStatus,
} from "@/lib/essApi";

export const Route = createFileRoute("/ess")({
  head: () => ({
    meta: [
      { title: "Employee Self Service · OnCloud HCM" },
      { name: "description", content: "Personal HR portal — payslips, leave, attendance, claims, and profile self-service for every employee." },
      { property: "og:title", content: "Employee Self Service · OnCloud HCM" },
      { property: "og:description", content: "One portal for payslips, leave, attendance and claims." },
    ],
  }),
  component: ESS,
});

const DOC_ICONS: Record<EmployeeDocument["kind"], typeof Receipt> = {
  form16: Receipt,
  offer: FileText,
  pan: IdCard,
  insurance: ShieldCheck,
  other: FileText,
};

function ESS() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [punchError, setPunchError] = useState<string | null>(null);

  // Redirect to /login if no token
  useEffect(() => {
    if (!isAuthenticated()) navigate({ to: "/login", search: { redirect: "/ess" } });
  }, [navigate]);

  const meQ = useQuery({ queryKey: ["ess", "me"], queryFn: essApi.me, enabled: isAuthenticated(), retry: 1 });
  const leaveQ = useQuery({ queryKey: ["ess", "leave"], queryFn: essApi.leaveBalances, enabled: isAuthenticated() });
  const paysQ = useQuery({ queryKey: ["ess", "payslips"], queryFn: essApi.payslips, enabled: isAuthenticated() });
  const docsQ = useQuery({ queryKey: ["ess", "docs"], queryFn: essApi.documents, enabled: isAuthenticated() });
  const attQ = useQuery({ queryKey: ["ess", "att", "week"], queryFn: () => essApi.attendance("week"), enabled: isAuthenticated() });
  const claimsQ = useQuery({ queryKey: ["ess", "claims"], queryFn: essApi.claims, enabled: isAuthenticated() });
  const statusQ = useQuery({
    queryKey: ["ess", "punch-status"],
    queryFn: essApi.punchStatus,
    enabled: isAuthenticated(),
    retry: false,
  });
  const punchesQ = useQuery({
    queryKey: ["ess", "punches"],
    queryFn: () => essApi.punchHistory(10),
    enabled: isAuthenticated(),
  });
  const dsrQ = useQuery({
    queryKey: ["ess", "dsr", "today"],
    queryFn: essApi.dsrToday,
    enabled: isAuthenticated(),
    retry: false,
  });


  // If any query 401s, kick to login
  useEffect(() => {
    const unauth = [meQ.error, leaveQ.error, paysQ.error, docsQ.error, attQ.error, claimsQ.error, statusQ.error]
      .some((e) => e instanceof ApiError && e.status === 401);
    if (unauth) {
      clearToken();
      navigate({ to: "/login", search: { redirect: "/ess" } });
    }
  }, [meQ.error, leaveQ.error, paysQ.error, docsQ.error, attQ.error, claimsQ.error, statusQ.error, navigate]);

  const punchedIn = !!statusQ.data?.punchedIn;

  const punchMut = useMutation({
    mutationFn: async () => {
      const coords = await requestGeo();
      return punchedIn ? essApi.punchOut(coords) : essApi.punchIn(coords);
    },
    onMutate: () => setPunchError(null),
    onSuccess: (next) => {
      qc.setQueryData(["ess", "punch-status"], next);
      // Refresh weekly hours, status, and punch history from server
      qc.invalidateQueries({ queryKey: ["ess", "att", "week"] });
      qc.invalidateQueries({ queryKey: ["ess", "punch-status"] });
      qc.invalidateQueries({ queryKey: ["ess", "punches"] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Punch failed";
      setPunchError(msg);
    },
  });

  const me = meQ.data;
  const leaveBalances = leaveQ.data ?? [];
  const totalLeave = leaveBalances.reduce((sum, l) => sum + l.balance, 0);
  const latestPayslip = paysQ.data?.[0];
  const pendingClaim = claimsQ.data?.find((c) => c.status === "pending");

  const punchBusy = punchMut.isPending || statusQ.isLoading;
  const PunchIcon = punchBusy ? Loader2 : punchedIn ? LogOut : LogIn;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Self service · personal portal"
        title={me ? `Welcome, ${me.name.split(" ")[0]}` : meQ.isLoading ? "Welcome…" : "Welcome"}
        description="Your payslips, leave, attendance and reimbursements — all in one place."
        actions={
          <>
            <Link
              to="/leave"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:border-ai/50 hover:text-ai"
            >
              <Plane className="h-4 w-4" /> Apply leave
            </Link>
            <button
              onClick={() => punchMut.mutate()}
              disabled={punchBusy}
              aria-pressed={punchedIn}
              title={buildPunchTooltip(statusQ.data)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium shadow-glow disabled:opacity-60 ${
                punchedIn
                  ? "bg-destructive text-destructive-foreground"
                  : "bg-gradient-ai text-white"
              }`}
            >
              <PunchIcon className={`h-4 w-4 ${punchBusy ? "animate-spin" : ""}`} />
              {punchBusy ? (punchedIn ? "Punching out…" : "Punching in…") : punchedIn ? "Punch out" : "Punch in"}
            </button>
            <button
              onClick={() => { clearToken(); navigate({ to: "/login", search: { redirect: "/ess" } }); }}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-muted-foreground hover:text-destructive"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </>
        }
      />

      {punchError && <ErrorBanner message={punchError} onRetry={() => punchMut.mutate()} />}

      {meQ.isError && (
        <ErrorBanner message={(meQ.error as Error)?.message ?? "Failed to load your profile."} />
      )}

      {/* DSR status banner */}
      <DsrStatusBanner
        loading={dsrQ.isLoading}
        filed={!!dsrQ.data}
        totalHours={dsrQ.data?.totalHours}
        taskCount={dsrQ.data?.tasks.length}
        punchedIn={punchedIn}
      />



      {/* Top stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={`Net pay${latestPayslip ? ` · ${latestPayslip.period}` : ""}`}
          value={paysQ.isLoading ? "—" : latestPayslip?.net ?? "—"}
          icon={<Wallet className="h-5 w-5" />}
          accent="ai"
          footer={latestPayslip ? latestPayslip.status : "No payslips yet"}
        />
        <StatCard
          label="Leave balance"
          value={leaveQ.isLoading ? "—" : String(totalLeave)}
          icon={<CalendarDays className="h-5 w-5" />}
          accent="success"
          footer={`Across ${leaveBalances.length} bucket${leaveBalances.length === 1 ? "" : "s"}`}
        />
        <StatCard
          label="Hours · this week"
          value={attQ.isLoading ? "—" : computeWeekHours(attQ.data ?? [])}
          icon={<Clock className="h-5 w-5" />}
          footer="Target 40h"
        />
        <StatCard
          label="Open claims"
          value={claimsQ.isLoading ? "—" : pendingClaim?.amount ?? "₹0"}
          icon={<CircleDollarSign className="h-5 w-5" />}
          accent={pendingClaim ? "warning" : undefined}
          footer={pendingClaim ? "1 pending approval" : "No pending claims"}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Profile */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <header className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">My profile</h2>
            <Link to="/employees" className="inline-flex items-center gap-1 text-xs font-medium text-ai hover:underline">
              <Pencil className="h-3 w-3" /> Edit
            </Link>
          </header>
          {meQ.isLoading || !me ? (
            <div className="mt-4 space-y-3">
              <Skeleton className="h-14 w-14 rounded-full" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : (
            <>
              <div className="mt-4 flex items-center gap-3">
                <div className="grid h-14 w-14 place-items-center rounded-full bg-gradient-ai text-base font-semibold text-white">
                  {me.initials ?? deriveInitials(me.name)}
                </div>
                <div className="min-w-0">
                  <div className="truncate font-medium">{me.name}</div>
                  <div className="truncate text-sm text-muted-foreground">{me.role}</div>
                </div>
              </div>
              <dl className="mt-5 space-y-2 text-sm">
                <Row label="Employee ID" value={me.employeeId} />
                {me.manager && <Row label="Manager" value={me.manager} />}
                <Row label="Work email" value={me.email} />
                {me.uan && <Row label="UAN" value={me.uan} />}
                {me.pfAccount && <Row label="PF account" value={me.pfAccount} />}
              </dl>
              {me.mobile && (
                <div className="mt-5 rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                    <Smartphone className="h-3.5 w-3.5 text-ai" /> Mobile {me.mobileVerifiedAt ? "verified" : "on file"}
                  </div>
                  <p className="mt-1">{me.mobile}{me.mobileVerifiedAt ? ` · last verified ${me.mobileVerifiedAt}` : ""}</p>
                </div>
              )}
            </>
          )}
        </section>

        {/* Leave balances */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card lg:col-span-2">
          <header className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Leave balances</h2>
            <Link to="/leave" className="text-xs font-medium text-ai hover:underline">See history →</Link>
          </header>
          {leaveQ.isLoading ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
            </div>
          ) : leaveQ.isError ? (
            <ErrorBanner message="Couldn't load leave balances." onRetry={() => leaveQ.refetch()} />
          ) : leaveBalances.length === 0 ? (
            <EmptyState text="No leave buckets configured for you yet." />
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {leaveBalances.map((l) => {
                const pct = l.total > 0 ? Math.min(100, Math.round((l.used / l.total) * 100)) : 0;
                return (
                  <div key={l.name} className="rounded-xl border border-border bg-background/40 p-4">
                    <div className="flex items-baseline justify-between">
                      <div className="text-sm font-medium">{l.name}</div>
                      <div className="font-display text-xl font-semibold tabular-nums">
                        {l.balance}<span className="text-xs font-normal text-muted-foreground"> / {l.total}</span>
                      </div>
                    </div>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-gradient-ai" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1.5 text-[11px] text-muted-foreground">Used {l.used} of {l.total} days</div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/leave" className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-xs font-medium text-white shadow-glow">
              <Plane className="h-3.5 w-3.5" /> Apply leave
            </Link>
            <button onClick={() => toast("AI drafted an optimal leave plan — review on the Leave page")} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium hover:border-ai/50 hover:text-ai">
              <Sparkles className="h-3.5 w-3.5" /> AI plan my year
            </button>
          </div>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Payslips */}
        <section className="rounded-2xl border border-border bg-card shadow-card lg:col-span-2">
          <header className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="font-display text-base font-semibold">Payslips</h2>
            <Link to="/payroll" className="text-xs font-medium text-ai hover:underline">All payslips →</Link>
          </header>
          {paysQ.isLoading ? (
            <ul className="divide-y divide-border">
              {[0, 1, 2].map((i) => <li key={i} className="px-5 py-3"><Skeleton className="h-8 w-full" /></li>)}
            </ul>
          ) : paysQ.isError ? (
            <div className="px-5 py-4"><ErrorBanner message="Couldn't load payslips." onRetry={() => paysQ.refetch()} /></div>
          ) : (paysQ.data?.length ?? 0) === 0 ? (
            <EmptyState text="No payslips released yet." />
          ) : (
            <ul className="divide-y divide-border">
              {paysQ.data!.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg bg-secondary"><Receipt className="h-4 w-4" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{p.period}</div>
                    <div className="text-xs text-muted-foreground">Net pay {p.net}</div>
                  </div>
                  <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-medium text-success-foreground">
                    <BadgeCheck className="mr-0.5 inline h-3 w-3" /> {p.status}
                  </span>
                  <PayslipDownload payslip={p} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Documents */}
        <section className="rounded-2xl border border-border bg-card shadow-card">
          <header className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="font-display text-base font-semibold">My documents</h2>
            <button onClick={() => toast("Document upload — coming soon")} className="text-xs font-medium text-ai hover:underline">Upload</button>
          </header>
          {docsQ.isLoading ? (
            <ul className="divide-y divide-border">
              {[0, 1, 2].map((i) => <li key={i} className="px-5 py-3"><Skeleton className="h-8 w-full" /></li>)}
            </ul>
          ) : docsQ.isError ? (
            <div className="px-5 py-4"><ErrorBanner message="Couldn't load documents." onRetry={() => docsQ.refetch()} /></div>
          ) : (docsQ.data?.length ?? 0) === 0 ? (
            <EmptyState text="No documents on file." />
          ) : (
            <ul className="divide-y divide-border">
              {docsQ.data!.map((d) => {
                const Icon = DOC_ICONS[d.kind] ?? FileText;
                return (
                  <li key={d.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="grid h-8 w-8 place-items-center rounded-md bg-secondary"><Icon className="h-3.5 w-3.5" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm">{d.name}</div>
                      <div className="text-[11px] text-muted-foreground">{d.size}</div>
                    </div>
                    <a href={d.url ?? "#"} target="_blank" rel="noreferrer">
                      <Download className="h-4 w-4 text-muted-foreground hover:text-ai" />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Attendance */}
        <section className="rounded-2xl border border-border bg-card shadow-card lg:col-span-2">
          <header className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="font-display text-base font-semibold">Recent attendance</h2>
            <Link to="/attendance" className="text-xs font-medium text-ai hover:underline">Full timesheet →</Link>
          </header>
          {attQ.isLoading ? (
            <div className="px-5 py-4"><Skeleton className="h-32 w-full" /></div>
          ) : attQ.isError ? (
            <div className="px-5 py-4"><ErrorBanner message="Couldn't load attendance." onRetry={() => attQ.refetch()} /></div>
          ) : (attQ.data?.length ?? 0) === 0 ? (
            <EmptyState text="No punches recorded this week." />
          ) : (
            <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-y-2 px-5 py-3 text-xs">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Day</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">In</div>
              <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Out</div>
              <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Hours</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Mode</div>
              {attQ.data!.map((r, i) => (
                <div key={`${r.day}-${i}`} className="contents">
                  <div className="py-1.5 font-medium">{r.day}</div>
                  <div className="py-1.5 font-mono tabular-nums">{r.in}</div>
                  <div className="px-3 py-1.5 font-mono tabular-nums">{r.out}</div>
                  <div className="px-3 py-1.5 font-mono tabular-nums">{r.hrs}</div>
                  <div className="py-1.5 text-muted-foreground">{r.note}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Claims */}
        <section className="rounded-2xl border border-border bg-card shadow-card">
          <header className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="font-display text-base font-semibold">Reimbursements</h2>
            <button onClick={() => toast("Open the Action Center to file a new reimbursement")} className="inline-flex items-center gap-1 text-xs font-medium text-ai hover:underline">
              <Plus className="h-3 w-3" /> New claim
            </button>
          </header>
          {claimsQ.isLoading ? (
            <ul className="divide-y divide-border">
              {[0, 1, 2].map((i) => <li key={i} className="px-5 py-3"><Skeleton className="h-8 w-full" /></li>)}
            </ul>
          ) : claimsQ.isError ? (
            <div className="px-5 py-4"><ErrorBanner message="Couldn't load claims." onRetry={() => claimsQ.refetch()} /></div>
          ) : (claimsQ.data?.length ?? 0) === 0 ? (
            <EmptyState text="No claims yet." />
          ) : (
            <ul className="divide-y divide-border">
              {claimsQ.data!.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{c.kind}</div>
                    <div className="text-[11px] text-muted-foreground capitalize">{c.status}</div>
                  </div>
                  <div className="font-display tabular-nums">{c.amount}</div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent punch locations */}
      <section className="rounded-2xl border border-border bg-card shadow-card">
        <header className="flex items-center justify-between border-b border-border px-5 py-3">
          <div>
            <h2 className="font-display text-base font-semibold">Recent punch locations</h2>
            <p className="text-[11px] text-muted-foreground">GPS coordinates captured at each punch in / out.</p>
          </div>
          <button
            onClick={() => punchesQ.refetch()}
            className="text-xs font-medium text-ai hover:underline disabled:opacity-60"
            disabled={punchesQ.isFetching}
          >
            {punchesQ.isFetching ? "Refreshing…" : "Refresh"}
          </button>
        </header>
        {punchesQ.isLoading ? (
          <ul className="divide-y divide-border">
            {[0, 1, 2].map((i) => <li key={i} className="px-5 py-3"><Skeleton className="h-10 w-full" /></li>)}
          </ul>
        ) : punchesQ.isError ? (
          <div className="px-5 py-4"><ErrorBanner message="Couldn't load punch history." onRetry={() => punchesQ.refetch()} /></div>
        ) : (punchesQ.data?.length ?? 0) === 0 ? (
          <EmptyState text="No punches recorded yet." />
        ) : (
          <ul className="divide-y divide-border">
            {punchesQ.data!.map((p) => <PunchRow key={p.id} punch={p} />)}
          </ul>
        )}
      </section>

      <p className="text-[11px] text-muted-foreground">
        ESS data is loaded live from <code>/api/me/*</code> using your bearer token.
      </p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-xs uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium text-foreground">{value}</dd>
    </div>
  );
}

function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 text-destructive" />
      <div className="flex-1">{message}</div>
      {onRetry && (
        <button onClick={onRetry} className="font-medium text-destructive hover:underline">Retry</button>
      )}
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="px-5 py-6 text-center text-xs text-muted-foreground">{text}</div>;
}

function PunchRow({ punch }: { punch: PunchEvent }) {
  const isIn = punch.kind === "in";
  const when = new Date(punch.at);
  const dateLabel = when.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const timeLabel = when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const loc = punch.location;
  const mapsUrl = loc ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}` : null;
  return (
    <li className="flex items-center gap-3 px-5 py-3 text-sm">
      <div
        className={`grid h-9 w-9 place-items-center rounded-lg ${
          isIn ? "bg-success/15 text-success-foreground" : "bg-destructive/15 text-destructive"
        }`}
        aria-label={isIn ? "Punch in" : "Punch out"}
      >
        {isIn ? <LogIn className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="font-medium capitalize">Punch {punch.kind}</span>
          <span className="text-[11px] text-muted-foreground">{dateLabel} · {timeLabel}</span>
        </div>
        {loc ? (
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <MapPin className="h-3 w-3 text-ai" />
            <span className="font-mono tabular-nums">{loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}</span>
            {typeof loc.accuracy === "number" && (
              <span className="rounded-full bg-secondary px-1.5 py-px text-[10px]">±{Math.round(loc.accuracy)} m</span>
            )}
          </div>
        ) : (
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground/80">
            <MapPinOff className="h-3 w-3" /> No location shared
          </div>
        )}
      </div>
      {mapsUrl && (
        <a
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-[11px] font-medium text-muted-foreground hover:border-ai/50 hover:text-ai"
          title="Open in Google Maps"
        >
          <MapPin className="h-3.5 w-3.5" /> Map
        </a>
      )}
    </li>
  );
}

function deriveInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function computeWeekHours(rows: { hrs: string }[]): string {
  let mins = 0;
  for (const r of rows) {
    const m = /^(\d+)h(?:\s*(\d+)m)?$/.exec(r.hrs.trim());
    if (m) mins += parseInt(m[1], 10) * 60 + (m[2] ? parseInt(m[2], 10) : 0);
  }
  if (mins === 0) return "—";
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

function buildPunchTooltip(s: PunchStatus | undefined): string | undefined {
  if (!s?.punchedIn) return undefined;
  const parts: string[] = [];
  if (s.since) parts.push(`Punched in since ${new Date(s.since).toLocaleTimeString()}`);
  if (s.location) {
    const { lat, lng, accuracy } = s.location;
    const acc = accuracy ? ` (±${Math.round(accuracy)}m)` : "";
    parts.push(`📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}${acc}`);
  } else {
    parts.push("📍 No location shared");
  }
  return parts.join(" · ");
}

function PayslipDownload({ payslip }: { payslip: Payslip }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const url = payslip.url;

  const filename = `payslip-${payslip.period.replace(/\s+/g, "-")}.pdf`;

  async function download() {
    if (!url) return;
    setErr(null);
    setBusy(true);
    try {
      const token = getToken();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (e) {
      // Fallback: open in new tab so the browser can handle auth/CORS itself.
      try { window.open(url, "_blank", "noopener,noreferrer"); } catch { /* ignore */ }
      setErr(e instanceof Error ? e.message : "Download failed");
    } finally {
      setBusy(false);
    }
  }

  if (!url) {
    return (
      <span
        title="No PDF available yet"
        className="inline-flex h-8 cursor-not-allowed items-center gap-1 rounded-md border border-border px-2 text-xs font-medium text-muted-foreground/60"
      >
        <Download className="h-3.5 w-3.5" /> PDF
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={download}
      disabled={busy}
      title={err ?? `Download ${filename}`}
      className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs font-medium text-muted-foreground hover:border-ai/50 hover:text-ai disabled:opacity-60"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
      PDF
    </button>
  );
}

function DsrStatusBanner({
  loading, filed, totalHours, taskCount, punchedIn,
}: {
  loading: boolean;
  filed: boolean;
  totalHours?: number;
  taskCount?: number;
  punchedIn: boolean;
}) {
  if (loading) return null;
  if (filed) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-success/20 text-success-foreground">
          <CheckCircle2 className="h-4 w-4" />
        </div>
        <div className="flex-1">
          <div className="font-medium text-success-foreground">DSR filed for today</div>
          <div className="text-xs text-muted-foreground">
            {totalHours ?? 0}h logged across {taskCount ?? 0} task{taskCount === 1 ? "" : "s"} ·
            attendance will be marked Present once you punch out.
          </div>
        </div>
        <Link
          to="/ess/dsr"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium hover:border-ai/50 hover:text-ai"
        >
          <ClipboardList className="h-3.5 w-3.5" /> Edit DSR
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-warning/20 text-warning-foreground">
        <ClipboardList className="h-4 w-4" />
      </div>
      <div className="flex-1">
        <div className="font-medium text-warning-foreground">Daily Status Report pending</div>
        <div className="text-xs text-muted-foreground">
          {punchedIn
            ? "You're punched in — submit today's DSR before punching out. Attendance is counted only after DSR is filed."
            : "Submit today's DSR to have your attendance counted. Punch-out is locked until then."}
        </div>
      </div>
      <Link
        to="/ess/dsr"
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-gradient-ai px-3 text-xs font-medium text-white shadow-glow"
      >
        <ClipboardList className="h-3.5 w-3.5" /> Submit DSR
      </Link>
    </div>
  );
}

