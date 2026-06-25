import type { AuditEntry } from "./employees";

const HEADERS = ["Timestamp", "Action", "Field", "Old value", "New value", "Actor"] as const;

function fmtTs(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function row(e: AuditEntry): string[] {
  return [
    fmtTs(e.ts),
    e.action === "reset" ? "Reset" : "Update",
    e.fieldLabel,
    e.oldValue,
    e.newValue,
    e.actor,
  ];
}

function escCsv(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

function escHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;",
  );
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function baseName(empId: string, empName: string | undefined): string {
  const safe = (empName ?? empId).trim().replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  const stamp = new Date().toISOString().slice(0, 10);
  return `audit_${safe}_${stamp}`;
}

export function exportAuditCsv(entries: AuditEntry[], empId: string, empName?: string) {
  const lines = [HEADERS.map(escCsv).join(",")];
  for (const e of entries) lines.push(row(e).map(escCsv).join(","));
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  download(blob, `${baseName(empId, empName)}.csv`);
}

export function exportAuditXls(entries: AuditEntry[], empId: string, empName?: string) {
  // HTML table with .xls extension — opens cleanly in Excel and Google Sheets.
  const rows = entries
    .map((e) => `<tr>${row(e).map((c) => `<td>${escHtml(c)}</td>`).join("")}</tr>`)
    .join("");
  const html = `<?xml version="1.0"?>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"/><title>Audit log</title>
<style>th{background:#f1f5f9;text-align:left;font-weight:bold;border:1px solid #cbd5e1;padding:6px}td{border:1px solid #e2e8f0;padding:6px;vertical-align:top}</style>
</head><body>
<h2>Audit log — ${escHtml(empName ?? empId)}</h2>
<p>Exported ${escHtml(new Date().toLocaleString())} · ${entries.length} entries</p>
<table><thead><tr>${HEADERS.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
</body></html>`;
  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8" });
  download(blob, `${baseName(empId, empName)}.xls`);
}

export function exportAuditPdf(entries: AuditEntry[], empId: string, empName?: string) {
  const rows = entries
    .map((e) => {
      const cells = row(e);
      const cls = e.action === "reset" ? " class=\"reset\"" : "";
      return `<tr${cls}>${cells.map((c, i) => `<td${i === 0 ? " class=\"ts\"" : ""}>${escHtml(c)}</td>`).join("")}</tr>`;
    })
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"/>
<title>Audit log — ${escHtml(empName ?? empId)}</title>
<style>
  *{box-sizing:border-box}
  body{font-family:-apple-system,Segoe UI,Roboto,Inter,sans-serif;color:#0f172a;margin:32px;font-size:11px}
  h1{font-size:18px;margin:0 0 4px}
  .meta{color:#64748b;font-size:10px;margin-bottom:14px}
  table{width:100%;border-collapse:collapse}
  th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}
  th{background:#f1f5f9;font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#475569}
  td.ts{white-space:nowrap;font-variant-numeric:tabular-nums;color:#475569}
  tr.reset td{background:#fef3c7}
  @media print{body{margin:14mm} .noprint{display:none}}
  .bar{margin-bottom:18px}
  .bar button{font:inherit;padding:8px 14px;border:1px solid #cbd5e1;background:#fff;border-radius:6px;cursor:pointer;margin-right:8px}
  .bar button.primary{background:#0f172a;color:#fff;border-color:#0f172a}
</style></head><body>
<div class="bar noprint">
  <button class="primary" onclick="window.print()">Save as PDF / Print</button>
  <button onclick="window.close()">Close</button>
</div>
<h1>Audit log — ${escHtml(empName ?? empId)}</h1>
<div class="meta">Exported ${escHtml(new Date().toLocaleString())} · ${entries.length} entries</div>
<table><thead><tr>${HEADERS.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
<script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250));</script>
</body></html>`;

  const w = window.open("", "_blank", "width=1024,height=768");
  if (!w) {
    // Fallback: download HTML
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    download(blob, `${baseName(empId, empName)}.html`);
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}
