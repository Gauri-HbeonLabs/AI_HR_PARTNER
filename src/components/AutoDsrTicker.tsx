import { useEffect } from "react";
import { runTick } from "@/lib/autoDsr";
import { flushDueDigests } from "@/lib/dsrDigestStore";

// Mounts a once-per-minute auto-DSR scheduler + digest flush on the client.
export function AutoDsrTicker() {
  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      try { runTick(); } catch { /* ignore */ }
      try { flushDueDigests(); } catch { /* ignore */ }
    };
    tick();
    const id = window.setInterval(tick, 60_000);
    const onVis = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { cancelled = true; window.clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  return null;
}
