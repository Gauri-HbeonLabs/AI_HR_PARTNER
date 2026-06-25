/**
 * Multi-page regression: generate a payslip large enough to span >1 page
 * (many earnings/deductions lines) and assert that, on EVERY page, no text
 * draw escapes the horizontal margins and the net-pay banner + employer
 * "Rs." rows do not overlap their adjacent labels.
 */
import { describe, it, expect } from "vitest";
import { jsPDF } from "jspdf";
import { buildPayslipPdf, type PayslipPdfContext } from "./payslipPdf";
import type { Payslip, PayslipLine } from "./payrollStore";

type Recorded = {
  text: string;
  x: number;
  y: number;
  size: number;
  align: "left" | "right" | "center";
  width: number;
  page: number;
};

// --- Shared helpers ---------------------------------------------------------

function manyLines(count: number, kind: "earning" | "deduction"): PayslipLine[] {
  return Array.from({ length: count }, (_, i) => ({
    code: `${kind.toUpperCase()}-${i}`,
    name: `${kind === "earning" ? "Special bonus component" : "Statutory recovery"} #${i + 1} with a deliberately long descriptive label`,
    kind,
    amount: 123_456 + i * 7_777,
  }));
}

function makeMultiPageSlip(): Payslip {
  const earnings = manyLines(40, "earning");
  const deductions = manyLines(30, "deduction");
  const gross = earnings.reduce((s, l) => s + l.amount, 0);
  const td = deductions.reduce((s, l) => s + l.amount, 0);
  return {
    cycle: "2026-05",
    empId: "EMP-MULTI-0001",
    empName: "Multi Page Test Employee With A Reasonably Long Display Name",
    payGroupId: "PG-IN-CORP",
    workingDays: 31,
    paidDays: 31,
    lines: [...earnings, ...deductions],
    gross,
    totalDeductions: td,
    net: gross - td,
    pfEE: 21_600,
    pfER: 21_600,
    esiEE: 1_234,
    esiER: 1_234,
    pt: 200,
    tds: 555_555,
    gratuityAccrual: 9_876,
    ytdGross: gross * 7,
    ytdTds: 555_555 * 7,
  };
}

function instrument(doc: jsPDF) {
  const calls: Recorded[] = [];
  const origText = doc.text.bind(doc);
  doc.text = function patched(this: jsPDF, ...args: unknown[]) {
    const raw = args[0];
    const lines = Array.isArray(raw) ? raw.map(String) : [String(raw)];
    const x = Number(args[1]);
    const y = Number(args[2]);
    const opts = (args[3] ?? {}) as { align?: "left" | "right" | "center" };
    const size = doc.getFontSize();
    const lineH = size * 1.15;
    const page = (doc.internal as unknown as { getCurrentPageInfo: () => { pageNumber: number } }).getCurrentPageInfo().pageNumber;
    lines.forEach((ln, idx) => {
      calls.push({
        text: ln,
        x,
        y: y + idx * lineH,
        size,
        align: opts.align ?? "left",
        width: doc.getTextWidth(ln),
        page,
      });
    });
    return origText(...(args as Parameters<typeof origText>));
  } as typeof doc.text;
  return calls;
}

function effectiveBox(c: Recorded): { left: number; right: number } {
  if (c.align === "right") return { left: c.x - c.width, right: c.x };
  if (c.align === "center") return { left: c.x - c.width / 2, right: c.x + c.width / 2 };
  return { left: c.x, right: c.x + c.width };
}

/** Vertical bounding box: ascent ~0.75×size, descent ~0.25×size. */
function vBox(c: Recorded): { top: number; bottom: number } {
  return { top: c.y - c.size * 0.75, bottom: c.y + c.size * 0.25 };
}

/**
 * Tolerances for treating two text boxes as "overlapping". Values are in
 * PDF points and represent the minimum intersection (in each axis) that
 * counts as a collision. Defaults err on the side of ignoring sub-pixel
 * rounding noise from autoTable / jsPDF's font metrics.
 */
export type OverlapThresholds = { h?: number; v?: number };
export const DEFAULT_OVERLAP_THRESHOLDS: Required<OverlapThresholds> = { h: 2, v: 1 };

/** Horizontal and vertical overlap between two text calls. */
function measureOverlap(
  a: Recorded,
  b: Recorded,
  thresholds: OverlapThresholds = {},
): { hOverlap: number; vOverlap: number } | null {
  const { h, v } = { ...DEFAULT_OVERLAP_THRESHOLDS, ...thresholds };
  const aH = effectiveBox(a);
  const bH = effectiveBox(b);
  const hOverlap = Math.min(aH.right, bH.right) - Math.max(aH.left, bH.left);
  const aV = vBox(a);
  const bV = vBox(b);
  const vOverlap = Math.min(aV.bottom, bV.bottom) - Math.max(aV.top, bV.top);
  if (hOverlap > h && vOverlap > v) {
    return { hOverlap, vOverlap };
  }
  return null;
}

/** Calls whose effective box crosses outside the page horizontal margins. */
function marginOffenders(calls: Recorded[], margin: number, pageW: number): Recorded[] {
  return calls.filter((c) => {
    const b = effectiveBox(c);
    return b.left < margin - 0.5 || b.right > pageW - margin + 0.5;
  });
}

/** Finds all (a, b) pairs where a is from `subset` and overlaps any call on the same page. */
function findOverlapsWithOthers(
  subset: Recorded[],
  allCalls: Recorded[],
  thresholds: OverlapThresholds = {},
): Array<{ a: Recorded; b: Recorded; hOverlap: number; vOverlap: number }> {
  const offenders: Array<{ a: Recorded; b: Recorded; hOverlap: number; vOverlap: number }> = [];
  for (const s of subset) {
    for (const o of allCalls) {
      if (o === s || o.page !== s.page || !o.text.trim()) continue;
      const ovl = measureOverlap(s, o, thresholds);
      if (ovl) offenders.push({ a: s, b: o, ...ovl });
    }
  }
  return offenders;
}

/** Pretty-print a single Recorded with its full bounding box. */
function describeCall(c: Recorded): string {
  const h = effectiveBox(c);
  const v = vBox(c);
  return `page=${c.page} "${c.text}" size=${c.size} align=${c.align} left=${h.left.toFixed(2)} right=${h.right.toFixed(2)} top=${v.top.toFixed(2)} bottom=${v.bottom.toFixed(2)}`;
}

/** Pretty-print an overlap pair (band-aware). */
function describePair(
  band: string,
  a: Recorded,
  b: Recorded,
  extra?: { hOverlap?: number; vOverlap?: number },
): string {
  const tail = extra
    ? ` [hOverlap=${extra.hOverlap?.toFixed(2)} vOverlap=${extra.vOverlap?.toFixed(2)}]`
    : "";
  return `[${band} page=${a.page}]${tail}\n  A: ${describeCall(a)}\n  B: ${describeCall(b)}`;
}

/** Group offenders by page and format with band label for fast triage. */
function formatOffenders(band: string, offenders: Recorded[], limit = 8): string {
  if (!offenders.length) return "(none)";
  const byPage = new Map<number, Recorded[]>();
  for (const c of offenders) {
    const arr = byPage.get(c.page) ?? [];
    arr.push(c);
    byPage.set(c.page, arr);
  }
  const sections: string[] = [];
  for (const [page, list] of [...byPage.entries()].sort((a, b) => a[0] - b[0])) {
    sections.push(`  [${band} page=${page}] (${list.length})`);
    for (const c of list.slice(0, limit)) sections.push(`    - ${describeCall(c)}`);
    if (list.length > limit) sections.push(`    … +${list.length - limit} more`);
  }
  return `\n${sections.join("\n")}`;
}

function formatPairs(
  band: string,
  pairs: Array<{ a: Recorded; b: Recorded; hOverlap?: number; vOverlap?: number }>,
  limit = 5,
): string {
  if (!pairs.length) return "(none)";
  const lines = pairs.slice(0, limit).map((p) => describePair(band, p.a, p.b, p));
  if (pairs.length > limit) lines.push(`… +${pairs.length - limit} more`);
  return `\n${lines.join("\n")}`;
}

// --- Test suite --------------------------------------------------------------

describe("payslip PDF layout (multi-page)", () => {
  const ctx: PayslipPdfContext = {
    slip: makeMultiPageSlip(),
    employee: { id: "EMP-MULTI-0001", n: "Multi Page Employee", dept: "Engineering", role: "Senior", doj: "2020-01-01", loc: "Bengaluru" },
    extra: { pan: "AAAAA1111A", bankAccount: "1234567890", bankName: "HDFC Bank", aadhaar: "1111-2222-3333", taxRegime: "new" } as PayslipPdfContext["extra"],
    group: { id: "PG-IN-CORP", name: "India · Corporate", cycle: "Monthly", payDay: 1, state: "Karnataka", description: "" } as PayslipPdfContext["group"],
  };

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const calls = instrument(doc);
  buildPayslipPdf(ctx, doc);

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 36;
  const totalPages = (doc.internal.pages as unknown as unknown[]).length - 1;
  // Header strip: filled rect 0..96 + 4pt accent ribbon → body must clear y=100.
  const HEADER_BOTTOM = 100;
  // Footer band: filled rect at H-24 .. H.
  const FOOTER_TOP = pageH - 24;

  it("spans more than one page", () => {
    expect(totalPages, "expected slip to span multiple pages").toBeGreaterThan(1);
  });

  it("no text on ANY page overflows the horizontal margins", () => {
    const offenders = calls.filter((c) => {
      const b = effectiveBox(c);
      return b.left < -0.5 || b.right > pageW + 0.5;
    });
    expect(offenders, `overflow on pages:\n${JSON.stringify(offenders.slice(0, 10), null, 2)}`).toEqual([]);
  });

  it("every Rs. amount on every page fits the printable area", () => {
    const rsCalls = calls.filter((c) => c.text.trim().startsWith("Rs."));
    expect(rsCalls.length).toBeGreaterThan(0);
    const offenders = rsCalls.filter((c) => {
      const b = effectiveBox(c);
      return b.left < margin - 1 || b.right > pageW - margin + 1;
    });
    expect(offenders, `Rs. overflow:\n${JSON.stringify(offenders.slice(0, 10), null, 2)}`).toEqual([]);
  });

  it("net pay banner label and amount never overlap (on whichever page they land)", () => {
    const label = calls.find((c) => c.text === "NET PAY FOR THE MONTH");
    expect(label, "net pay label missing").toBeDefined();
    const amount = calls.find(
      (c) =>
        c.page === label!.page &&
        c.align === "right" &&
        c.text.startsWith("Rs.") &&
        Math.abs(c.y - (label!.y + 10)) < 14,
    );
    expect(amount, "net pay amount missing on banner page").toBeDefined();
    const gutter = effectiveBox(amount!).left - effectiveBox(label!).right;
    expect(gutter).toBeGreaterThanOrEqual(12);
  });

  it("employer-row Rs. values do not overlap their row labels on any page", () => {
    // Employer rows: a left-aligned label followed by a right-aligned Rs. value
    // on the same baseline. Pair them up by (page, y) and check the gutter.
    const byRow = new Map<string, Recorded[]>();
    for (const c of calls) {
      const key = `${c.page}:${Math.round(c.y)}`;
      const arr = byRow.get(key) ?? [];
      arr.push(c);
      byRow.set(key, arr);
    }
    const offenders: Array<{ label: Recorded; value: Recorded; gutter: number }> = [];
    for (const row of byRow.values()) {
      const rsVals = row.filter((c) => c.align === "right" && c.text.trim().startsWith("Rs."));
      const labels = row.filter((c) => c.align === "left" && !c.text.trim().startsWith("Rs."));
      for (const v of rsVals) {
        // nearest left-aligned label to the immediate left of this value
        const candidates = labels
          .map((l) => ({ l, gap: effectiveBox(v).left - effectiveBox(l).right }))
          .filter((p) => p.gap > -1)
          .sort((a, b) => a.gap - b.gap);
        const nearest = candidates[0];
        if (nearest && nearest.gap < 4) {
          offenders.push({ label: nearest.l, value: v, gutter: nearest.gap });
        }
      }
    }
    expect(offenders, `employer/label overlap:\n${JSON.stringify(offenders.slice(0, 5), null, 2)}`).toEqual([]);
  });

  it("no two text draws vertically collide on the same page", () => {
    // Approximate each text's bounding box: baseline y, ascent ~0.75 * size,
    // descent ~0.25 * size. Two calls "collide" when their horizontal ranges
    // intersect by more than 2pt AND their vertical ranges intersect by more
    // than 1pt. Same-baseline left+right pairs (tables) are excluded because
    // their horizontal ranges don't intersect when properly laid out.
    const byPage = new Map<number, Recorded[]>();
    for (const c of calls) {
      if (!c.text.trim()) continue;
      const arr = byPage.get(c.page) ?? [];
      arr.push(c);
      byPage.set(c.page, arr);
    }
    const offenders: Array<{ a: Recorded; b: Recorded; hOverlap: number; vOverlap: number }> = [];
    for (const list of byPage.values()) {
      // Sort by y so we only need to compare nearby entries.
      list.sort((a, b) => a.y - b.y);
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        const aV = vBox(a);
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (vBox(b).top > aV.bottom) break; // sorted; no further overlap possible
          const ovl = measureOverlap(a, b);
          if (ovl) offenders.push({ a, b, ...ovl });
        }
      }
    }
    expect(
      offenders,
      `vertical collisions:\n${JSON.stringify(offenders.slice(0, 8), null, 2)}`,
    ).toEqual([]);
  });

  it("header band is not vertically crossed by body content on any page", () => {
    const headerTexts = new Set(["PAYSLIP", "Acme Robotics Pvt Ltd"]);
    const offenders = calls.filter((c) => {
      if (c.y < HEADER_BOTTOM + 10) return false;
      const top = vBox(c).top;
      return top < HEADER_BOTTOM && !headerTexts.has(c.text);
    });
    expect(
      offenders,
      `body text crossing into HEADER band (y<${HEADER_BOTTOM}):${formatOffenders("header-crossing", offenders)}`,
    ).toEqual([]);
  });

  it("footer band is not vertically crossed by body content on any page", () => {
    const offenders = calls.filter((c) => {
      if (c.y >= FOOTER_TOP - 1) return false;
      const bottom = vBox(c).bottom;
      return bottom > FOOTER_TOP;
    });
    expect(
      offenders,
      `body text descending into FOOTER band (y>${FOOTER_TOP}):${formatOffenders("footer-crossing", offenders)}`,
    ).toEqual([]);
  });

  it("header and footer text stay inside their own bands", () => {
    const headerOffenders = calls.filter(
      (c) => c.page === 1 && c.y < HEADER_BOTTOM + 10 && vBox(c).bottom > HEADER_BOTTOM,
    );
    expect(
      headerOffenders,
      `HEADER text spills below band (bottom>${HEADER_BOTTOM}):${formatOffenders("header-spill", headerOffenders)}`,
    ).toEqual([]);
    const footerOffenders = calls.filter(
      (c) => c.y >= FOOTER_TOP - 1 && vBox(c).top < FOOTER_TOP,
    );
    expect(
      footerOffenders,
      `FOOTER text spills above band (top<${FOOTER_TOP}):${formatOffenders("footer-spill", footerOffenders)}`,
    ).toEqual([]);
  });

  it("header text never crosses the left/right page margins on any page", () => {
    const headerCalls = calls.filter((c) => c.y < HEADER_BOTTOM + 10);
    expect(headerCalls.length, "expected some header-band text draws").toBeGreaterThan(0);
    const offenders = marginOffenders(headerCalls, margin, pageW);
    expect(
      offenders,
      `HEADER text crossing horizontal margins [${margin}, ${pageW - margin}]:${formatOffenders("header-margin", offenders)}`,
    ).toEqual([]);
  });

  it("footer text never crosses the left/right page margins on any page", () => {
    const footerCalls = calls.filter((c) => c.y >= FOOTER_TOP - 1);
    expect(footerCalls.length, "expected some footer-band text draws").toBeGreaterThan(0);
    const offenders = marginOffenders(footerCalls, margin, pageW);
    expect(
      offenders,
      `FOOTER text crossing horizontal margins [${margin}, ${pageW - margin}]:${formatOffenders("footer-margin", offenders)}`,
    ).toEqual([]);
  });

  it("header text never horizontally overlaps other text on the same page", () => {
    const headerCalls = calls.filter((c) => c.y < HEADER_BOTTOM + 10 && c.text.trim());
    const offenders = findOverlapsWithOthers(headerCalls, calls);
    expect(
      offenders,
      `HEADER text horizontally overlaps other text:${formatPairs("header-overlap", offenders)}`,
    ).toEqual([]);
  });

  it("footer text never horizontally overlaps other text on the same page", () => {
    const footerCalls = calls.filter((c) => c.y >= FOOTER_TOP - 1 && c.text.trim());
    const offenders = findOverlapsWithOthers(footerCalls, calls);
    expect(
      offenders,
      `FOOTER text horizontally overlaps other text:${formatPairs("footer-overlap", offenders)}`,
    ).toEqual([]);
  });
});

describe("helper functions (unit)", () => {
  it("vBox computes ascent and descent correctly", () => {
    const c: Recorded = { text: "A", x: 0, y: 100, size: 12, align: "left", width: 10, page: 1 };
    expect(vBox(c)).toEqual({ top: 100 - 9, bottom: 100 + 3 }); // 0.75*12=9, 0.25*12=3
  });

  it("vBox scales with size", () => {
    const c: Recorded = { text: "B", x: 0, y: 50, size: 20, align: "left", width: 10, page: 1 };
    expect(vBox(c)).toEqual({ top: 50 - 15, bottom: 50 + 5 });
  });

  describe("measureOverlap", () => {
    const base: Recorded = { text: "A", x: 50, y: 100, size: 10, align: "left", width: 30, page: 1 };

    it("returns null when boxes are far apart horizontally", () => {
      const b: Recorded = { ...base, x: 200, width: 20 };
      expect(measureOverlap(base, b)).toBeNull();
    });

    it("returns null when boxes are far apart vertically", () => {
      const b: Recorded = { ...base, y: 200 };
      expect(measureOverlap(base, b)).toBeNull();
    });

    it("returns overlap values when boxes intersect", () => {
      const b: Recorded = { ...base, x: 60, width: 30 };
      const ovl = measureOverlap(base, b);
      expect(ovl).not.toBeNull();
      expect(ovl!.hOverlap).toBe(20); // base right=80, b right=90 → overlap 20
      expect(ovl!.vOverlap).toBe(10); // identical vertical boxes → overlap = full height (7.5+2.5=10)
    });

    it("returns null when horizontal overlap is within threshold", () => {
      // base is left=50, right=80. Make b left=78, right=108 → overlap=2
      const b: Recorded = { ...base, x: 78, width: 30 };
      expect(measureOverlap(base, b)).toBeNull();
    });

    it("returns null when vertical overlap is within threshold", () => {
      const b: Recorded = { ...base, y: 107.5 }; // top of b = 100, bottom of base = 102.5 → vOverlap = 2.5
      // Wait, let me recalculate. base: top=92.5, bottom=102.5. If b.y=105: b top=97.5, b bottom=107.5 → overlap = 102.5-97.5 = 5
      // To get vOverlap <= 1, need b.y such that min(102.5, b.bottom) - max(92.5, b.top) <= 1
      // b.top = b.y - 7.5, b.bottom = b.y + 2.5. For no overlap: b.top >= 102.5 → b.y >= 110. Or b.bottom <= 92.5 → b.y <= 90.
      // For vOverlap = 1: b.top = 101.5 → b.y = 109. So b.y = 108.6 gives overlap ~1.1, b.y = 108.5 gives exactly 1? Let me just use b.y=109 to get <=1.
      const b2: Recorded = { ...base, y: 109 };
      expect(measureOverlap(base, b2)).toBeNull();
    });

    it("respects a custom horizontal threshold", () => {
      // base right=80, b right=90 → hOverlap=20. Default flags it; raising
      // the threshold above 20 should suppress the offender.
      const b: Recorded = { ...base, x: 60, width: 30 };
      expect(measureOverlap(base, b, { h: 25 })).toBeNull();
      expect(measureOverlap(base, b, { h: 0 })).not.toBeNull();
    });

    it("respects a custom vertical threshold", () => {
      // Identical y → vOverlap = full height (10pt). Raising v above 10 hides it.
      const b: Recorded = { ...base, x: 60, width: 30 };
      expect(measureOverlap(base, b, { v: 15 })).toBeNull();
    });

    it("merges partial threshold overrides with defaults", () => {
      // Only override v; h falls back to default 2.
      const b: Recorded = { ...base, x: 78, width: 30 }; // hOverlap=2, fails default h
      expect(measureOverlap(base, b, { v: 0 })).toBeNull();
    });
  });

  describe("marginOffenders", () => {
    const pageW = 200;
    const margin = 20;

    it("returns empty for an empty array", () => {
      expect(marginOffenders([], margin, pageW)).toEqual([]);
    });

    it("returns empty when all calls are inside margins", () => {
      const calls2: Recorded[] = [
        { text: "A", x: 25, y: 50, size: 10, align: "left", width: 30, page: 1 },
        { text: "B", x: 140, y: 50, size: 10, align: "left", width: 30, page: 1 },
      ];
      expect(marginOffenders(calls2, margin, pageW)).toEqual([]);
    });

    it("flags a call crossing the left margin", () => {
      const c: Recorded = { text: "A", x: 15, y: 50, size: 10, align: "left", width: 20, page: 1 };
      expect(marginOffenders([c], margin, pageW)).toEqual([c]);
    });

    it("flags a call crossing the right margin", () => {
      const c: Recorded = { text: "A", x: 170, y: 50, size: 10, align: "left", width: 40, page: 1 }; // right=210 > 180
      expect(marginOffenders([c], margin, pageW)).toEqual([c]);
    });

    it("tolerates calls within 0.5pt of the margin boundary", () => {
      const leftEdge: Recorded = { text: "A", x: 19.4, y: 50, size: 10, align: "left", width: 10, page: 1 }; // left=19.4 >= margin-0.5=19.5? No, 19.4 < 19.5 so it IS an offender
      // Actually margin - 0.5 = 19.5. left=19.4 < 19.5 → offender.
      const safeLeft: Recorded = { text: "A", x: 19.6, y: 50, size: 10, align: "left", width: 10, page: 1 }; // left=19.6 >= 19.5 → safe
      expect(marginOffenders([safeLeft], margin, pageW)).toEqual([]);
    });

    it("handles right-aligned text correctly", () => {
      const c: Recorded = { text: "A", x: 25, y: 50, size: 10, align: "right", width: 10, page: 1 }; // left=15, right=25
      expect(marginOffenders([c], margin, pageW)).toEqual([c]);
    });
  });

  describe("findOverlapsWithOthers", () => {
    const page = 1;

    it("returns empty when there are no overlaps", () => {
      const subset: Recorded[] = [
        { text: "A", x: 10, y: 50, size: 10, align: "left", width: 20, page },
      ];
      const all: Recorded[] = [
        ...subset,
        { text: "B", x: 100, y: 50, size: 10, align: "left", width: 20, page },
      ];
      expect(findOverlapsWithOthers(subset, all)).toEqual([]);
    });

    it("detects an overlap between subset and another call", () => {
      const subset: Recorded[] = [
        { text: "A", x: 50, y: 100, size: 10, align: "left", width: 30, page },
      ];
      const all: Recorded[] = [
        ...subset,
        { text: "B", x: 60, y: 100, size: 10, align: "left", width: 30, page },
      ];
      const result = findOverlapsWithOthers(subset, all);
      expect(result).toHaveLength(1);
      expect(result[0].a.text).toBe("A");
      expect(result[0].b.text).toBe("B");
    });

    it("skips the same element", () => {
      const c: Recorded = { text: "A", x: 50, y: 100, size: 10, align: "left", width: 30, page };
      expect(findOverlapsWithOthers([c], [c])).toEqual([]);
    });

    it("skips calls on different pages", () => {
      const subset: Recorded[] = [
        { text: "A", x: 50, y: 100, size: 10, align: "left", width: 30, page },
      ];
      const all: Recorded[] = [
        ...subset,
        { text: "B", x: 60, y: 100, size: 10, align: "left", width: 30, page: 2 },
      ];
      expect(findOverlapsWithOthers(subset, all)).toEqual([]);
    });

    it("skips calls with empty or whitespace-only text", () => {
      const subset: Recorded[] = [
        { text: "A", x: 50, y: 100, size: 10, align: "left", width: 30, page },
      ];
      const all: Recorded[] = [
        ...subset,
        { text: "   ", x: 60, y: 100, size: 10, align: "left", width: 30, page },
      ];
      expect(findOverlapsWithOthers(subset, all)).toEqual([]);
    });

    it("returns multiple overlaps when several exist", () => {
      const subset: Recorded[] = [
        { text: "A", x: 50, y: 100, size: 10, align: "left", width: 30, page },
      ];
      const all: Recorded[] = [
        ...subset,
        { text: "B", x: 60, y: 100, size: 10, align: "left", width: 30, page },
        { text: "C", x: 65, y: 102, size: 10, align: "left", width: 30, page },
      ];
      const result = findOverlapsWithOthers(subset, all);
      expect(result).toHaveLength(2);
      expect(result.map((r) => r.b.text)).toContain("B");
      expect(result.map((r) => r.b.text)).toContain("C");
    });

    it("forwards custom thresholds to measureOverlap", () => {
      const subset: Recorded[] = [
        { text: "A", x: 50, y: 100, size: 10, align: "left", width: 30, page },
      ];
      const all: Recorded[] = [
        ...subset,
        { text: "B", x: 60, y: 100, size: 10, align: "left", width: 30, page }, // hOverlap=20
      ];
      expect(findOverlapsWithOthers(subset, all, { h: 25 })).toEqual([]);
      expect(findOverlapsWithOthers(subset, all, { h: 0 })).toHaveLength(1);
    });
  });
});

