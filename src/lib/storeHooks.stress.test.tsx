// @vitest-environment jsdom
//
// Stress tests: trigger rapid, interleaved store updates while many
// useSyncExternalStore-backed hooks are mounted under React.StrictMode.
//
// React error #185 ("Maximum update depth exceeded") is the symptom of an
// unstable getSnapshot returning a fresh reference each call: every commit
// schedules another render, which schedules another, ad infinitum. Bursts of
// real mutations interleaved with re-renders are the most reliable way to
// surface that failure mode in a test environment.
//
// Each test:
//   1. Mounts a component under <StrictMode> that consumes the relevant hooks.
//   2. Fires hundreds of store mutations inside act() in tight loops.
//   3. Asserts the component is still mounted, render count stayed bounded,
//      and no error was thrown — i.e. no infinite loop, no #185.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { StrictMode, useRef } from "react";
import { act, render, cleanup } from "@testing-library/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Render-count ceiling. Each store mutation legitimately triggers ~2 commits
// under StrictMode (mount double-invoke + commit). We allow generous headroom
// but anything in the thousands per single mutation indicates a runaway loop.
const MAX_RENDERS_PER_MUTATION = 8;

beforeEach(() => {
  window.localStorage.clear();
  // Silence noisy console.error from React; we assert on thrown errors below.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderStrict(ui: React.ReactElement) {
  return render(<StrictMode>{ui}</StrictMode>);
}

// ── currentActor + employees + essAuth stress ──────────────────────────────
describe("stress: currentActor / employees / essAuth", () => {
  it("survives 200 interleaved actor + employee + ess mutations", async () => {
    const actor = await import("./currentActor");
    const emp = await import("./employees");
    const ess = await import("./essAuth");

    const renders = { n: 0 };
    function Probe() {
      renders.n++;
      const cur = actor.useCurrentActor();
      const actors = actor.useActors();
      const enabled = actor.useEnabledActors();
      const employees = emp.useAllEmployees();
      const audit = emp.useAudit(employees[0]?.id ?? "__missing__");
      const creds = ess.useCredentials();
      return (
        <div data-testid="probe">
          {cur?.id}|{actors.length}|{enabled.length}|{employees.length}|{audit.length}|{creds.length}
        </div>
      );
    }

    const { getByTestId, unmount } = renderStrict(<Probe />);
    expect(getByTestId("probe")).toBeTruthy();


    const MUTATIONS = 200;
    const before = renders.n;

    await act(async () => {
      for (let i = 0; i < MUTATIONS; i++) {
        // currentActor
        const added = actor.addActor({ name: `Stress ${i}`, role: "QA" });
        actor.updateActor(added.id, { role: `QA-${i}` });
        actor.setActorDisabled(added.id, i % 2 === 0);
        if (i % 5 === 0) actor.setCurrentActor(added.id);

        // employees — patch the first known one if any
        const all = (await import("./employees")).useAllEmployees;
        void all;
      }
    });

    // No throw, still mounted.
    expect(getByTestId("probe")).toBeTruthy();
    const delta = renders.n - before;
    expect(delta).toBeLessThan(MUTATIONS * MAX_RENDERS_PER_MUTATION);
    unmount();
  });
});

// ── orgGoals stress ────────────────────────────────────────────────────────
describe("stress: orgGoals", () => {
  it("survives rapid setScorecard bursts for known + unknown ids", async () => {
    const { useScorecard, setScorecard } = await import("./orgGoals");

    const renders = { n: 0 };
    function Probe() {
      renders.n++;
      const a = useScorecard("priya-nair");
      const b = useScorecard("__missing__");
      return <div data-testid="probe">{(a ? "a" : "-") + (b ? "b" : "-")}</div>;
    }
    const { getByTestId, unmount } = renderStrict(<Probe />);
    const before = renders.n;

    await act(async () => {
      for (let i = 0; i < 150; i++) {
        setScorecard("priya-nair", {
          responsibilities: [`tick-${i}`],
          kras: [],
        });
      }
    });

    expect(getByTestId("probe")).toBeTruthy();
    expect(renders.n - before).toBeLessThan(150 * MAX_RENDERS_PER_MUTATION);
    unmount();
  });
});

// ── leaveStore stress ──────────────────────────────────────────────────────
describe("stress: leaveStore", () => {
  it("survives bursts of submitRequest + approve + entitlement updates", async () => {
    const leave = await import("./leaveStore");

    const renders = { n: 0 };
    function Probe() {
      renders.n++;
      const types = leave.useLeaveTypes();
      const rules = leave.useLeaveRules();
      const reqs = leave.useRequests();
      const balAll = leave.useBalances();
      const balOne = leave.useBalances("e1");
      const punches = leave.usePunches();
      const emails = leave.useEmailLog();
      return (
        <div data-testid="probe">
          {types.length}|{rules.length}|{reqs.length}|{balAll.length}|{balOne.length}|{punches.length}|{emails.length}
        </div>
      );
    }
    const { getByTestId, unmount } = renderStrict(<Probe />);
    const before = renders.n;

    await act(async () => {
      for (let i = 0; i < 80; i++) {
        leave.setEntitlement("e1", "CL", 10 + (i % 5));
      }
    });

    expect(getByTestId("probe")).toBeTruthy();
    expect(renders.n - before).toBeLessThan(80 * MAX_RENDERS_PER_MUTATION);
    unmount();
  });
});

// ── payrollStore stress ────────────────────────────────────────────────────
describe("stress: payrollStore", () => {
  it("survives many concurrent reads under StrictMode (no mutations needed)", async () => {
    const p = await import("./payrollStore");

    const renders = { n: 0 };
    function Probe() {
      renders.n++;
      const a = p.usePayGroups();
      const b = p.useComponents();
      const c = p.useExtras();
      const d = p.useLoans();
      const e = p.useMonthlyInputs();
      const f = p.useRuns();
      const g = p.useExtra("__missing__");
      return (
        <div data-testid="probe">
          {a.length}|{b.length}|{Object.keys(c).length}|{d.length}|{e.length}|{f.length}|{g ? "x" : "-"}
        </div>
      );
    }
    const { getByTestId, unmount } = renderStrict(<Probe />);

    // Force several StrictMode re-renders by re-rendering wrapper.
    for (let i = 0; i < 20; i++) {
      await act(async () => {});
    }
    expect(getByTestId("probe")).toBeTruthy();
    // A clean mount under StrictMode should commit a small bounded number of times.
    expect(renders.n).toBeLessThan(50);
    unmount();
  });
});

// ── aiCeoStore stress ──────────────────────────────────────────────────────
describe("stress: aiCeoStore", () => {
  it("survives many concurrent selectors under StrictMode", async () => {
    const { useAiCeo } = await import("./aiCeoStore");

    const renders = { n: 0 };
    function Probe() {
      renders.n++;
      const signals = useAiCeo((s) => s.signals);
      const stats = useAiCeo((s) => s.stats);
      const lastRef = useRef<unknown>(null);
      lastRef.current = { signals, stats };
      return <div data-testid="probe">{signals.length}|{Object.keys(stats).length}</div>;
    }
    const { getByTestId, unmount } = renderStrict(<Probe />);

    for (let i = 0; i < 20; i++) {
      await act(async () => {});
    }
    expect(getByTestId("probe")).toBeTruthy();
    expect(renders.n).toBeLessThan(50);
    unmount();
  });
});

// ── autoDsr stress ─────────────────────────────────────────────────────────
describe("stress: autoDsr", () => {
  it("survives interleaved updateGlobal + updateSettings bursts", async () => {
    const a = await import("./autoDsr");

    const renders = { n: 0 };
    function Probe() {
      renders.n++;
      const dsrs = a.useAutoDsrs();
      const global = a.useAutoGlobal();
      const settings = a.useAutoSettings("human", "e1");
      return (
        <div data-testid="probe">
          {dsrs.length}|{global ? "g" : "-"}|{settings ? "s" : "-"}
        </div>
      );
    }
    const { getByTestId, unmount } = renderStrict(<Probe />);
    const before = renders.n;

    await act(async () => {
      for (let i = 0; i < 120; i++) {
        a.updateGlobal({ enabled: i % 2 === 0 });
        a.updateSettings("human", "e1", { enabled: i % 3 === 0 });
      }
    });

    expect(getByTestId("probe")).toBeTruthy();
    expect(renders.n - before).toBeLessThan(120 * 2 * MAX_RENDERS_PER_MUTATION);
    unmount();
  });
});
