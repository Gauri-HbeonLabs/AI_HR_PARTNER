// @vitest-environment jsdom
//
// Reference-stability regression tests for every useSyncExternalStore hook.
//
// useSyncExternalStore requires getSnapshot to return the SAME reference
// between calls when the store hasn't changed. Returning a freshly built
// object/array each call triggers React error #185 ("Maximum update depth
// exceeded") under StrictMode and many other runtime scenarios.
//
// For each hook we verify:
//   1. The hook does not throw on mount.
//   2. The value reference is stable across multiple re-renders with no
//      store mutation.
//
// If anyone reintroduces a `() => state.x.filter(...)` style snapshot or
// returns a fresh `[]` / `{}` literal as the fallback, the matching test
// will fail.

import { describe, it, expect, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  // Fresh localStorage per test so stores reload deterministically.
  window.localStorage.clear();
});

function expectStable<T>(getValue: () => T, rerender: () => void): T {
  const first = getValue();
  rerender();
  rerender();
  rerender();
  const after = getValue();
  expect(after).toBe(first);
  return first;
}

// ── currentActor ────────────────────────────────────────────────────────────
describe("currentActor hooks — reference stability", () => {
  it("useCurrentActor is stable", async () => {
    const { useCurrentActor } = await import("./currentActor");
    const { result, rerender } = renderHook(() => useCurrentActor());
    expectStable(() => result.current, rerender);
  });
  it("useActors is stable", async () => {
    const { useActors } = await import("./currentActor");
    const { result, rerender } = renderHook(() => useActors());
    expectStable(() => result.current, rerender);
  });
  it("useEnabledActors is stable", async () => {
    const { useEnabledActors } = await import("./currentActor");
    const { result, rerender } = renderHook(() => useEnabledActors());
    expectStable(() => result.current, rerender);
  });
});

// ── essAuth ─────────────────────────────────────────────────────────────────
describe("essAuth hooks — reference stability", () => {
  it("useCredentials is stable", async () => {
    const { useCredentials } = await import("./essAuth");
    const { result, rerender } = renderHook(() => useCredentials());
    expectStable(() => result.current, rerender);
  });
});

// ── employees ───────────────────────────────────────────────────────────────
describe("employees hooks — reference stability", () => {
  it("useAllEmployees is stable", async () => {
    const { useAllEmployees } = await import("./employees");
    const { result, rerender } = renderHook(() => useAllEmployees());
    expectStable(() => result.current, rerender);
  });
  it("useEmployee is stable", async () => {
    const { useAllEmployees, useEmployee } = await import("./employees");
    const all = renderHook(() => useAllEmployees()).result.current;
    const id = all[0]?.id ?? "e1";
    const { result, rerender } = renderHook(() => useEmployee(id));
    expectStable(() => result.current, rerender);
  });
  it("useAudit returns a stable empty array for an unknown id", async () => {
    const { useAudit } = await import("./employees");
    const { result, rerender } = renderHook(() => useAudit("__missing__"));
    expectStable(() => result.current, rerender);
  });
});

// ── orgGoals ────────────────────────────────────────────────────────────────
describe("orgGoals hooks — reference stability", () => {
  it("useScorecard is stable for a known id", async () => {
    const { useScorecard } = await import("./orgGoals");
    const { result, rerender } = renderHook(() => useScorecard("priya-nair"));
    expectStable(() => result.current, rerender);
  });
  it("useScorecard is stable for an unknown id", async () => {
    const { useScorecard } = await import("./orgGoals");
    const { result, rerender } = renderHook(() => useScorecard("__missing__"));
    expectStable(() => result.current, rerender);
  });
});

// ── aiCeoStore ──────────────────────────────────────────────────────────────
describe("aiCeoStore hooks — reference stability", () => {
  it("useAiCeo with identity selector is stable", async () => {
    const { useAiCeo } = await import("./aiCeoStore");
    const { result, rerender } = renderHook(() => useAiCeo((s) => s.signals));
    expectStable(() => result.current, rerender);
  });
  it("useAiCeo with nested-property selector is stable", async () => {
    const { useAiCeo } = await import("./aiCeoStore");
    const { result, rerender } = renderHook(() => useAiCeo((s) => s.stats));
    expectStable(() => result.current, rerender);
  });
});

// ── leaveStore ──────────────────────────────────────────────────────────────
describe("leaveStore hooks — reference stability", () => {
  it("useLeaveTypes is stable", async () => {
    const { useLeaveTypes } = await import("./leaveStore");
    const { result, rerender } = renderHook(() => useLeaveTypes());
    expectStable(() => result.current, rerender);
  });
  it("useLeaveRules is stable", async () => {
    const { useLeaveRules } = await import("./leaveStore");
    const { result, rerender } = renderHook(() => useLeaveRules());
    expectStable(() => result.current, rerender);
  });
  it("useRequests is stable", async () => {
    const { useRequests } = await import("./leaveStore");
    const { result, rerender } = renderHook(() => useRequests());
    expectStable(() => result.current, rerender);
  });
  it("useBalances() (no filter) is stable", async () => {
    const { useBalances } = await import("./leaveStore");
    const { result, rerender } = renderHook(() => useBalances());
    expectStable(() => result.current, rerender);
  });
  it("useBalances(employeeId) is stable — filtered snapshot cached", async () => {
    const { useBalances } = await import("./leaveStore");
    const { result, rerender } = renderHook(() => useBalances("e1"));
    expectStable(() => result.current, rerender);
  });
  it("usePunches is stable", async () => {
    const { usePunches } = await import("./leaveStore");
    const { result, rerender } = renderHook(() => usePunches());
    expectStable(() => result.current, rerender);
  });
  it("useEmailLog is stable", async () => {
    const { useEmailLog } = await import("./leaveStore");
    const { result, rerender } = renderHook(() => useEmailLog());
    expectStable(() => result.current, rerender);
  });
});

// ── payrollStore ────────────────────────────────────────────────────────────
describe("payrollStore hooks — reference stability", () => {
  it("usePayGroups is stable", async () => {
    const { usePayGroups } = await import("./payrollStore");
    const { result, rerender } = renderHook(() => usePayGroups());
    expectStable(() => result.current, rerender);
  });
  it("useComponents is stable", async () => {
    const { useComponents } = await import("./payrollStore");
    const { result, rerender } = renderHook(() => useComponents());
    expectStable(() => result.current, rerender);
  });
  it("useExtras is stable", async () => {
    const { useExtras } = await import("./payrollStore");
    const { result, rerender } = renderHook(() => useExtras());
    expectStable(() => result.current, rerender);
  });
  it("useExtra(id) is stable for unknown id (returns undefined)", async () => {
    const { useExtra } = await import("./payrollStore");
    const { result, rerender } = renderHook(() => useExtra("__missing__"));
    expectStable(() => result.current, rerender);
  });
  it("useLoans is stable", async () => {
    const { useLoans } = await import("./payrollStore");
    const { result, rerender } = renderHook(() => useLoans());
    expectStable(() => result.current, rerender);
  });
  it("useMonthlyInputs is stable", async () => {
    const { useMonthlyInputs } = await import("./payrollStore");
    const { result, rerender } = renderHook(() => useMonthlyInputs());
    expectStable(() => result.current, rerender);
  });
  it("useRuns is stable", async () => {
    const { useRuns } = await import("./payrollStore");
    const { result, rerender } = renderHook(() => useRuns());
    expectStable(() => result.current, rerender);
  });
});
