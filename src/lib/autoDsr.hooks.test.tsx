// @vitest-environment jsdom
//
// Regression tests for React error #185 ("Maximum update depth exceeded").
//
// useSyncExternalStore REQUIRES getSnapshot to return a stable reference
// between calls when the underlying store hasn't changed. If it returns a
// new object/array each call, React renders forever and throws #185.
//
// These tests render the hooks repeatedly and assert reference stability,
// stable behavior across re-renders, and a single new reference per emit().

import { describe, it, expect, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { act } from "react";
import {
  useAutoDsrs,
  useAutoGlobal,
  useAutoSettings,
  updateGlobal,
  updateSettings,
} from "./autoDsr";

// Enable React's test-environment act() support.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;


beforeEach(() => {
  window.localStorage.clear();
});

describe("useAutoGlobal — snapshot stability (React #185 guard)", () => {
  it("returns the same reference across re-renders with no store changes", () => {
    const { result, rerender } = renderHook(() => useAutoGlobal());
    const first = result.current;
    rerender();
    rerender();
    rerender();
    expect(result.current).toBe(first);
  });

  it("does not throw 'Maximum update depth exceeded' on mount", () => {
    expect(() => renderHook(() => useAutoGlobal())).not.toThrow();
  });

  it("produces a new reference exactly when the store emits", () => {
    const { result, rerender } = renderHook(() => useAutoGlobal());
    const before = result.current;
    act(() => { updateGlobal({ defaultCutoffHour: 21 }); });
    rerender();
    const after = result.current;
    expect(after).not.toBe(before);
    expect(after.defaultCutoffHour).toBe(21);
    // And stable again afterwards.
    rerender();
    expect(result.current).toBe(after);
  });
});

describe("useAutoDsrs — snapshot stability (React #185 guard)", () => {
  it("returns the same array reference across re-renders with no changes", () => {
    const { result, rerender } = renderHook(() => useAutoDsrs());
    const first = result.current;
    rerender();
    rerender();
    expect(result.current).toBe(first);
  });

  it("returns the same reference for distinct filter args across re-renders", () => {
    const { result, rerender } = renderHook(() => useAutoDsrs({ status: "draft" }));
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it("does not throw on mount", () => {
    expect(() => renderHook(() => useAutoDsrs())).not.toThrow();
    expect(() => renderHook(() => useAutoDsrs({ status: "approved" }))).not.toThrow();
  });
});

describe("useAutoSettings — snapshot stability (React #185 guard)", () => {
  it("returns the same reference across re-renders with no store changes", () => {
    const { result, rerender } = renderHook(() => useAutoSettings("human", "u1"));
    const first = result.current;
    rerender();
    rerender();
    expect(result.current).toBe(first);
  });

  it("does not throw on mount", () => {
    expect(() => renderHook(() => useAutoSettings("human", "u1"))).not.toThrow();
  });

  it("produces a new reference exactly when the entry is updated", () => {
    const { result, rerender } = renderHook(() => useAutoSettings("human", "u1"));
    const before = result.current;
    act(() => { updateSettings("human", "u1", { cutoffHour: 22 }); });
    rerender();
    expect(result.current).not.toBe(before);
    expect(result.current.cutoffHour).toBe(22);
    rerender();
    const stable = result.current;
    rerender();
    expect(result.current).toBe(stable);
  });
});
