import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight, Crosshair, Download, MapPin, MapPinOff, Target } from "lucide-react";
import { essApi, type PunchEvent } from "@/lib/essApi";

const LOW_ACCURACY_M = 100; // punches with accuracy worse than this are flagged

function csvEscape(v: string | number | null | undefined) {
  if (v == null) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportPunchesCsv(
  punches: PunchEvent[],
  weekStart: Date,
  weekEnd: Date,
  kind: "both" | "in" | "out",
) {
  const header = ["timestamp", "kind", "latitude", "longitude", "accuracy_m"];
  const rows = [...punches]
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
    .map((p) => [
      new Date(p.at).toISOString(),
      p.kind,
      p.location?.lat ?? "",
      p.location?.lng ?? "",
      p.location?.accuracy ?? "",
    ]);
  const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const endLabel = iso(new Date(weekEnd.getTime() - 1));
  const filename = `punches_${iso(weekStart)}_${endLabel}_${kind}.csv`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// --- date helpers (week = Monday → Sunday) ---
function startOfWeek(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = (x.getDay() + 6) % 7; // 0 = Mon
  x.setDate(x.getDate() - day);
  return x;
}
function endOfWeek(d: Date) {
  const x = startOfWeek(d);
  x.setDate(x.getDate() + 7);
  return x;
}
function fmtRange(s: Date, e: Date) {
  const end = new Date(e.getTime() - 1);
  const o: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  return `${s.toLocaleDateString(undefined, o)} – ${end.toLocaleDateString(undefined, o)}`;
}

type KindFilter = "both" | "in" | "out";

export function PunchMap() {
  const [anchor, setAnchor] = useState(() => startOfWeek(new Date()));
  const [kind, setKind] = useState<KindFilter>("both");
  const [focus, setFocus] = useState<{ id: string; nonce: number } | null>(null);
  const weekEnd = useMemo(() => endOfWeek(anchor), [anchor]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["ess", "punches", "map", 200],
    queryFn: () => essApi.punchHistory(200),
  });

  const weekPunches = useMemo(() => {
    if (!data) return [] as PunchEvent[];
    const s = anchor.getTime();
    const e = weekEnd.getTime();
    return data.filter((p) => {
      const t = new Date(p.at).getTime();
      return t >= s && t < e && p.location;
    });
  }, [data, anchor, weekEnd]);

  const counts = useMemo(
    () => ({
      in: weekPunches.filter((p) => p.kind === "in").length,
      out: weekPunches.filter((p) => p.kind === "out").length,
    }),
    [weekPunches],
  );

  const filteredPunches = useMemo(
    () => (kind === "both" ? weekPunches : weekPunches.filter((p) => p.kind === kind)),
    [weekPunches, kind],
  );

  return (
    <div className="rounded-2xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div>
          <h3 className="font-display text-lg font-semibold">My punch map</h3>
          <p className="text-xs text-muted-foreground">
            GPS-tagged punches for the selected week.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAnchor((a) => { const x = new Date(a); x.setDate(x.getDate() - 7); return x; })}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border hover:bg-secondary"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[10rem] text-center font-mono text-xs text-muted-foreground">
            {fmtRange(anchor, weekEnd)}
          </span>
          <button
            onClick={() => setAnchor((a) => { const x = new Date(a); x.setDate(x.getDate() + 7); return x; })}
            disabled={weekEnd.getTime() > Date.now() + 1}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border hover:bg-secondary disabled:opacity-40"
            aria-label="Next week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="p-4">
        {isLoading ? (
          <div className="h-72 animate-pulse rounded-lg bg-secondary/40" />
        ) : isError ? (
          <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-sm text-muted-foreground">
            Couldn’t load punch history.
            <button onClick={() => refetch()} className="rounded-md bg-secondary px-3 py-1 text-xs hover:bg-muted">
              Retry
            </button>
          </div>
        ) : weekPunches.length === 0 ? (
          <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-sm text-muted-foreground">
            <MapPinOff className="h-6 w-6" />
            No GPS-tagged punches this week.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <KindFilterBar value={kind} onChange={setKind} counts={counts} />
              <button
                type="button"
                onClick={() => exportPunchesCsv(filteredPunches, anchor, weekEnd, kind)}
                disabled={filteredPunches.length === 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-secondary disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
            <div className="mt-3">
              <AccuracySummary punches={filteredPunches} />
            </div>
            <div className="mt-3">
              {filteredPunches.length === 0 ? (
                <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-sm text-muted-foreground">
                  <MapPinOff className="h-6 w-6" />
                  No punch-{kind === "in" ? "ins" : "outs"} this week.
                </div>
              ) : (
                <>
                  <LeafletMap punches={filteredPunches} focus={focus} />
                  <PunchList
                    punches={filteredPunches}
                    onZoom={(id) => setFocus({ id, nonce: Date.now() })}
                    activeId={focus?.id ?? null}
                  />
                </>
              )}
            </div>
          </>
        )}

        {weekPunches.length > 0 && (
          <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
            {kind !== "out" && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-success" /> Punch in
              </span>
            )}
            {kind !== "in" && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-destructive" /> Punch out
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full ring-2 ring-warning ring-offset-1 ring-offset-card" /> Low accuracy
            </span>
            <span className="ml-auto inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {filteredPunches.length} of {weekPunches.length} point{weekPunches.length === 1 ? "" : "s"}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ---- Kind filter ----

function KindFilterBar({
  value,
  onChange,
  counts,
}: {
  value: KindFilter;
  onChange: (v: KindFilter) => void;
  counts: { in: number; out: number };
}) {
  const opts: { v: KindFilter; label: string; count: number; dot: string }[] = [
    { v: "both", label: "Both", count: counts.in + counts.out, dot: "bg-foreground/40" },
    { v: "in", label: "Punch in", count: counts.in, dot: "bg-success" },
    { v: "out", label: "Punch out", count: counts.out, dot: "bg-destructive" },
  ];
  return (
    <div role="tablist" aria-label="Punch kind filter" className="inline-flex rounded-lg border border-border bg-secondary/40 p-1 text-xs">
      {opts.map((o) => {
        const active = value === o.v;
        return (
          <button
            key={o.v}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.v)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
              active
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${o.dot}`} />
            {o.label}
            <span className="font-mono text-[10px] text-muted-foreground">({o.count})</span>
          </button>
        );
      })}
    </div>
  );
}

// ---- Accuracy summary ----

function AccuracySummary({ punches }: { punches: PunchEvent[] }) {
  const withAcc = punches.filter((p) => p.location?.accuracy != null);
  const avg = withAcc.length
    ? Math.round(withAcc.reduce((s, p) => s + (p.location!.accuracy ?? 0), 0) / withAcc.length)
    : null;
  const low = punches.filter((p) => (p.location?.accuracy ?? 0) > LOW_ACCURACY_M);
  const best = withAcc.reduce<number | null>(
    (m, p) => (m == null ? p.location!.accuracy! : Math.min(m, p.location!.accuracy!)),
    null,
  );

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-lg border border-border bg-secondary/30 p-3">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Crosshair className="h-3.5 w-3.5" /> Avg accuracy
        </div>
        <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
          {avg != null ? `±${avg} m` : "—"}
        </div>
      </div>
      <div className="rounded-lg border border-border bg-secondary/30 p-3">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="h-3.5 w-3.5" /> Best fix
        </div>
        <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
          {best != null ? `±${Math.round(best)} m` : "—"}
        </div>
      </div>
      <div
        className={`rounded-lg border p-3 ${
          low.length > 0
            ? "border-warning/40 bg-warning/10"
            : "border-border bg-secondary/30"
        }`}
      >
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <AlertTriangle className="h-3.5 w-3.5" /> Low accuracy ( &gt;{LOW_ACCURACY_M} m )
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-lg font-semibold tabular-nums">
            {low.length}
          </span>
          <span className="text-xs text-muted-foreground">
            of {punches.length}
          </span>
        </div>
      </div>
    </div>
  );
}

// ---- Helpers ----

function punchId(p: PunchEvent) {
  return `${p.kind}-${p.at}`;
}

// ---- Leaflet (client-only) ----

type LMap = { setView: (c: [number, number], z: number) => void; remove: () => void };
type LMarker = { openPopup: () => void };

function LeafletMap({
  punches,
  focus,
}: {
  punches: PunchEvent[];
  focus: { id: string; nonce: number } | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LMap | null>(null);
  const markersRef = useRef<Map<string, LMarker>>(new Map());

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !containerRef.current) return;

      const pts = punches
        .filter((p) => p.location)
        .map((p) => ({ ...p, loc: p.location! }));
      if (pts.length === 0) return;

      const map = L.map(containerRef.current, { zoomControl: true });
      mapRef.current = map as unknown as LMap;
      markersRef.current = new Map();

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);

      const bounds = L.latLngBounds(pts.map((p) => [p.loc.lat, p.loc.lng] as [number, number]));

      const makeIcon = (kind: "in" | "out", lowAcc: boolean) =>
        L.divIcon({
          className: "",
          html: `<span style="
            display:inline-block;width:14px;height:14px;border-radius:9999px;
            background:${kind === "in" ? "oklch(0.72 0.17 150)" : "oklch(0.62 0.22 25)"};
            border:2px solid white;
            box-shadow:${lowAcc
              ? "0 0 0 3px oklch(0.78 0.16 80), 0 1px 4px rgba(0,0,0,.35)"
              : "0 1px 4px rgba(0,0,0,.35)"};
          "></span>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });

      pts.forEach((p) => {
        const when = new Date(p.at).toLocaleString(undefined, {
          weekday: "short", hour: "2-digit", minute: "2-digit",
        });
        const accVal = p.loc.accuracy;
        const lowAcc = (accVal ?? 0) > LOW_ACCURACY_M;
        const acc = accVal ? ` · ±${Math.round(accVal)}m` : "";
        const flag = lowAcc ? `<br/><span style="color:#b45309;font-size:11px">⚠ Low accuracy</span>` : "";
        const marker = L.marker([p.loc.lat, p.loc.lng], { icon: makeIcon(p.kind, lowAcc) })
          .addTo(map)
          .bindPopup(
            `<strong>Punch ${p.kind}</strong><br/>${when}${acc}${flag}<br/>` +
            `<span style="font-family:ui-monospace,monospace;font-size:11px">` +
            `${p.loc.lat.toFixed(5)}, ${p.loc.lng.toFixed(5)}</span>`
          );
        markersRef.current.set(punchId(p), marker as unknown as LMarker);
        if (accVal && accVal > 0) {
          L.circle([p.loc.lat, p.loc.lng], {
            radius: accVal,
            color: lowAcc ? "oklch(0.78 0.16 80)" : "oklch(0.72 0.17 150)",
            weight: 1,
            opacity: 0.6,
            fillOpacity: lowAcc ? 0.15 : 0.08,
          }).addTo(map);
        }
      });

      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });

      cleanup = () => map.remove();
    })();

    return () => {
      cancelled = true;
      cleanup?.();
      mapRef.current = null;
      markersRef.current = new Map();
    };
  }, [punches]);

  // Fly to focused punch when requested
  useEffect(() => {
    if (!focus || !mapRef.current) return;
    const p = punches.find((x) => punchId(x) === focus.id);
    if (!p?.location) return;
    mapRef.current.setView([p.location.lat, p.location.lng], 17);
    const marker = markersRef.current.get(focus.id);
    marker?.openPopup();
  }, [focus, punches]);

  return <div ref={containerRef} className="h-72 w-full overflow-hidden rounded-lg border border-border" />;
}

// ---- Punch list ----

function PunchList({
  punches,
  onZoom,
  activeId,
}: {
  punches: PunchEvent[];
  onZoom: (id: string) => void;
  activeId: string | null;
}) {
  const sorted = [...punches].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-border">
      <div className="flex items-center justify-between border-b border-border bg-secondary/30 px-3 py-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Punch list
        </h4>
        <span className="font-mono text-[10px] text-muted-foreground">{sorted.length}</span>
      </div>
      <ul className="max-h-64 divide-y divide-border overflow-y-auto text-sm">
        {sorted.map((p) => {
          const id = punchId(p);
          const acc = p.location?.accuracy;
          const lowAcc = (acc ?? 0) > LOW_ACCURACY_M;
          const when = new Date(p.at).toLocaleString(undefined, {
            weekday: "short", hour: "2-digit", minute: "2-digit",
          });
          const isActive = activeId === id;
          return (
            <li
              key={id}
              className={`flex items-center gap-3 px-3 py-2 transition-colors ${
                isActive ? "bg-primary/5" : "hover:bg-secondary/30"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  p.kind === "in" ? "bg-success" : "bg-destructive"
                }`}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium capitalize">Punch {p.kind}</span>
                  <span className="font-mono text-xs text-muted-foreground">{when}</span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {p.location
                    ? `${p.location.lat.toFixed(5)}, ${p.location.lng.toFixed(5)}`
                    : "—"}
                </div>
              </div>
              <span
                className={`hidden font-mono text-xs tabular-nums sm:inline ${
                  lowAcc ? "text-warning-foreground" : "text-muted-foreground"
                }`}
              >
                {acc != null ? `±${Math.round(acc)} m` : "—"}
                {lowAcc && <AlertTriangle className="ml-1 inline h-3 w-3" />}
              </span>
              <button
                type="button"
                onClick={() => onZoom(id)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs font-medium hover:bg-secondary"
                aria-label="Zoom to pin"
              >
                <Target className="h-3 w-3" /> Zoom
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
