// @vitest-environment jsdom
//
// PRODUCTION-MODE stress tests.
//
// React only throws the minified error #185 ("Maximum update depth exceeded")
// in its production build. The dev build throws an unminified message, and
// @testing-library/react relies on `React.act`, which the production bundle
// does not export — so the regular stress suite cannot exercise this path.
//
// This suite runs ONLY when NODE_ENV=production (set by the npm script that
// loads it). It bypasses RTL entirely and drives React the same way a real
// deployed app does:
//   * `createRoot(container).render(...)`
//   * `flushSync` to force synchronous commits after every store mutation
//   * `<StrictMode>` wrapper to double-invoke and surface unstable snapshots
//
// If any useSyncExternalStore hook ever returns a fresh reference per call,
// the burst loops here will recurse forever and the test will time out /
// throw error #185 — exactly the failure mode users see in production.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { StrictMode, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";

// Skip the whole suite in dev mode — React.act-less RTL flows assume prod.
const isProd = process.env.NODE_ENV === "production";
const describeProd = isProd ? describe : describe.skip;

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  window.localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  try {
    flushSync(() => root?.unmount());
  } catch {
    /* ignore unmount errors */
  }
  container?.remove();
  container = null;
  root = null;
});

function mount(ui: ReactElement) {
  flushSync(() => {
    root!.render(<StrictMode>{ui}</StrictMode>);
  });
}

const MAX_RENDERS_PER_MUTATION = 8;

describeProd("PROD stress: currentActor + employees + essAuth", () => {
  it("survives 200 actor mutations without infinite render", async () => {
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

    mount(<Probe />);
    const before = renders.n;
    const N = 200;

    flushSync(() => {
      for (let i = 0; i < N; i++) {
        const added = actor.addActor({ name: `Stress ${i}`, role: "QA" });
        actor.updateActor(added.id, { role: `QA-${i}` });
        actor.setActorDisabled(added.id, i % 2 === 0);
        if (i % 5 === 0) actor.setCurrentActor(added.id);
      }
    });

    expect(container!.querySelector('[data-testid="probe"]')).toBeTruthy();
    expect(renders.n - before).toBeLessThan(N * MAX_RENDERS_PER_MUTATION);
  });
});

describeProd("PROD stress: orgGoals", () => {
  it("survives rapid setScorecard bursts", async () => {
    const { useScorecard, setScorecard } = await import("./orgGoals");

    const renders = { n: 0 };
    function Probe() {
      renders.n++;
      const a = useScorecard("priya-nair");
      const b = useScorecard("__missing__");
      return <div data-testid="probe">{(a ? "a" : "-") + (b ? "b" : "-")}</div>;
    }
    mount(<Probe />);
    const before = renders.n;
    const N = 150;

    flushSync(() => {
      for (let i = 0; i < N; i++) {
        setScorecard("priya-nair", {
          responsibilities: [`tick-${i}`],
          kras: [],
        });
      }
    });

    expect(container!.querySelector('[data-testid="probe"]')).toBeTruthy();
    expect(renders.n - before).toBeLessThan(N * MAX_RENDERS_PER_MUTATION);
  });
});

describeProd("PROD stress: leaveStore", () => {
  it("survives entitlement bursts with all leave hooks mounted", async () => {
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
    mount(<Probe />);
    const before = renders.n;
    const N = 80;

    flushSync(() => {
      for (let i = 0; i < N; i++) {
        leave.setEntitlement("e1", "CL", 10 + (i % 5));
      }
    });

    expect(container!.querySelector('[data-testid="probe"]')).toBeTruthy();
    expect(renders.n - before).toBeLessThan(N * MAX_RENDERS_PER_MUTATION);
  });
});

describeProd("PROD stress: payrollStore", () => {
  it("mounts every payroll hook under StrictMode without runaway", async () => {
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
    mount(<Probe />);

    // Force several flush cycles to mimic real-app re-render churn.
    for (let i = 0; i < 20; i++) {
      flushSync(() => {
        root!.render(<StrictMode><Probe /></StrictMode>);
      });
    }
    expect(container!.querySelector('[data-testid="probe"]')).toBeTruthy();
    expect(renders.n).toBeLessThan(200);
  });
});

describeProd("PROD stress: aiCeoStore", () => {
  it("mounts multiple selectors under StrictMode without runaway", async () => {
    const { useAiCeo } = await import("./aiCeoStore");

    const renders = { n: 0 };
    function Probe() {
      renders.n++;
      const signals = useAiCeo((s) => s.signals);
      const stats = useAiCeo((s) => s.stats);
      return <div data-testid="probe">{signals.length}|{Object.keys(stats).length}</div>;
    }
    mount(<Probe />);

    for (let i = 0; i < 20; i++) {
      flushSync(() => {
        root!.render(<StrictMode><Probe /></StrictMode>);
      });
    }
    expect(container!.querySelector('[data-testid="probe"]')).toBeTruthy();
    expect(renders.n).toBeLessThan(200);
  });
});

describeProd("PROD stress: autoDsr", () => {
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
    mount(<Probe />);
    const before = renders.n;
    const N = 120;

    flushSync(() => {
      for (let i = 0; i < N; i++) {
        a.updateGlobal({ enabled: i % 2 === 0 });
        a.updateSettings("human", "e1", { enabled: i % 3 === 0 });
      }
    });

    expect(container!.querySelector('[data-testid="probe"]')).toBeTruthy();
    expect(renders.n - before).toBeLessThan(N * 2 * MAX_RENDERS_PER_MUTATION);
  });
});
