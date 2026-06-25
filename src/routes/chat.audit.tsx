import { createFileRoute } from "@tanstack/react-router";
import { useSyncExternalStore, useMemo, useState } from "react";
import {
  ShieldCheck,
  Trash2,
  Search,
  X,
  FileText,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  listExportAuditEntries,
  subscribeExportAudit,
  clearExportAuditLog,
  type ExportAuditEntry,
} from "@/lib/exportAuditLog";

export const Route = createFileRoute("/chat/audit")({
  component: ChatAuditPage,
});

function useExportAudit(): ExportAuditEntry[] {
  return useSyncExternalStore(
    subscribeExportAudit,
    () => listExportAuditEntries(),
    () => [],
  );
}

function fmt(ts: number) {
  return new Date(ts).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" });
}

function dateInputValue(ts: number | undefined) {
  if (!ts) return "";
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateInput(v: string): number | undefined {
  if (!v) return undefined;
  const d = new Date(v + "T00:00:00");
  return isNaN(d.getTime()) ? undefined : d.getTime();
}

type SortableField = "exportId" | "timestamp" | "userName" | "role" | "pdfBytes";

function SortHeader({
  label,
  field,
  sortField,
  sortDir,
  onSort,
  align,
}: {
  label: string;
  field: SortableField;
  sortField: SortableField;
  sortDir: "asc" | "desc";
  onSort: (field: SortableField) => void;
  align?: "left" | "right";
}) {
  const active = sortField === field;
  const Icon = active ? (sortDir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <button
      className={`flex items-center gap-1 ${align === "right" ? "ml-auto" : ""} hover:text-foreground`}
      onClick={() => onSort(field)}
    >
      {label}
      <Icon className={`h-3 w-3 ${active ? "text-foreground" : "text-muted-foreground/60"}`} />
    </button>
  );
}

function ChatAuditPage() {
  const entries = useExportAudit();
  const [selected, setSelected] = useState<ExportAuditEntry | null>(null);

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortField, setSortField] = useState<SortableField>("timestamp");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const handleSort = (field: SortableField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const from = parseDateInput(fromDate);
    const to = parseDateInput(toDate);
    const toEnd = to ? to + 86_400_000 - 1 : undefined; // inclusive end-of-day

    const base = entries.filter((e) => {
      if (q) {
        const hay = [
          e.exportId,
          e.userName,
          e.role,
          e.threadId,
          e.threadTitle,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (roleFilter !== "ALL" && e.role !== roleFilter) return false;
      if (from !== undefined && e.timestamp < from) return false;
      if (toEnd !== undefined && e.timestamp > toEnd) return false;
      return true;
    });

    const dir = sortDir === "asc" ? 1 : -1;
    return [...base].sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (typeof av === "string" && typeof bv === "string") {
        return av.localeCompare(bv) * dir;
      }
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * dir;
      }
      return 0;
    });
  }, [entries, query, roleFilter, fromDate, toDate, sortField, sortDir]);

  // Reset to first page whenever filters change
  useMemo(() => {
    setPage(1);
  }, [query, roleFilter, fromDate, toDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const clampedPage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (clampedPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, clampedPage, pageSize]);

  const roles = useMemo(() => {
    const set = new Set(entries.map((e) => e.role));
    return Array.from(set).sort();
  }, [entries]);

  const hasFilters = query || roleFilter !== "ALL" || fromDate || toDate;

  const clearFilters = () => {
    setQuery("");
    setRoleFilter("ALL");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const json = useMemo(
    () => JSON.stringify(filtered, null, 2),
    [filtered],
  );

  const downloadJson = () => {
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oncloud-chat-export-audit-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const onClear = () => {
    if (confirm("Clear the local export audit log? This cannot be undone.")) {
      clearExportAuditLog();
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-background/60 px-4 py-3 backdrop-blur">
        <div>
          <h1 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" />
            PDF Export Audit Log
          </h1>
          <p className="text-[11px] text-muted-foreground">
            On-device record of every chat PDF export — Export ID, user, role, thread, timestamp, and SHA-256 hash of the PDF bytes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={downloadJson} disabled={filtered.length === 0}>
            Download JSON
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={onClear}
            disabled={entries.length === 0}
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" /> Clear
          </Button>
        </div>
      </header>

      <div className="border-b bg-muted/30 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search Export ID, user, role, thread…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 w-64 pl-7 text-xs"
            />
          </div>

          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="h-8 w-36 text-xs">
              <SelectValue placeholder="All roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All roles</SelectItem>
              {roles.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1">
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-8 w-36 text-xs"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-8 w-36 text-xs"
            />
          </div>

          {hasFilters && (
            <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs" onClick={clearFilters}>
              <X className="h-3 w-3" /> Reset
            </Button>
          )}

          <div className="ml-auto text-[11px] text-muted-foreground">
            {filtered.length} of {entries.length} entries
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {entries.length === 0 ? (
          <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
            No exports yet. Each time you export a chat as PDF, an audit entry will be recorded here.
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
            No entries match your filters.
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">
                    <SortHeader label="Export ID" field="exportId" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  </th>
                  <th className="px-3 py-2">
                    <SortHeader label="When" field="timestamp" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  </th>
                  <th className="px-3 py-2">
                    <SortHeader label="User" field="userName" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  </th>
                  <th className="px-3 py-2">
                    <SortHeader label="Role" field="role" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  </th>
                  <th className="px-3 py-2">Thread</th>
                  <th className="px-3 py-2 text-right">Msgs</th>
                  <th className="px-3 py-2 text-right">
                    <SortHeader label="Size" field="pdfBytes" sortField={sortField} sortDir={sortDir} onSort={handleSort} align="right" />
                  </th>
                  <th className="px-3 py-2">SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((e) => (
                  <tr
                    key={e.exportId}
                    className="border-t hover:bg-muted/30 cursor-pointer"
                    onClick={() => setSelected(e)}
                  >
                    <td className="px-3 py-2 font-mono">{e.exportId}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{fmt(e.timestamp)}</td>
                    <td className="px-3 py-2">{e.userName}</td>
                    <td className="px-3 py-2">{e.role}</td>
                    <td className="px-3 py-2">
                      <div className="truncate" title={e.threadId}>{e.threadTitle}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">{e.threadId}</div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{e.messageCount}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{(e.pdfBytes / 1024).toFixed(1)} KB</td>
                    <td className="px-3 py-2">
                      <code
                        className="block max-w-[18rem] truncate font-mono text-[10px]"
                        title={e.pdfSha256}
                      >
                        {e.pdfSha256}
                      </code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between border-t bg-muted/30 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground">Rows</span>
                <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
                  <SelectTrigger className="h-7 w-16 text-[11px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[10, 25, 50, 100].map((n) => (
                      <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={clampedPage <= 1}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {clampedPage} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={clampedPage >= totalPages}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="text-[11px] text-muted-foreground tabular-nums">
                {(clampedPage - 1) * pageSize + 1}–{Math.min(clampedPage * pageSize, filtered.length)} of {filtered.length}
              </div>
            </div>
          </div>
        )}
      </div>

      <Sheet open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          {selected && (
            <>
              <SheetHeader className="mb-4">
                <SheetTitle className="flex items-center gap-2 text-sm">
                  <FileText className="h-4 w-4 text-primary" />
                  Export Details
                </SheetTitle>
              </SheetHeader>

              <div className="space-y-5 text-sm">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Export ID</div>
                  <div className="font-mono">{selected.exportId}</div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Timestamp</div>
                    <div>{fmt(selected.timestamp)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Role</div>
                    <Badge variant="secondary">{selected.role}</Badge>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">User</div>
                  <div>{selected.userName}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{selected.userId}</div>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Thread</div>
                  <div>{selected.threadTitle}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{selected.threadId}</div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Messages</div>
                    <div className="tabular-nums">{selected.messageCount}</div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">PDF Size</div>
                    <div className="tabular-nums">{selected.pdfBytes.toLocaleString()} bytes ({(selected.pdfBytes / 1024).toFixed(2)} KB)</div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">SHA-256 Hash</div>
                  <code className="block break-all rounded-md bg-muted p-2 font-mono text-[11px]">
                    {selected.pdfSha256}
                  </code>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
