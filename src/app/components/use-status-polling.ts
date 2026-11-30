"use client";

import { useEffect, useRef } from "react";

/**
 * Re-read persisted status while a payment is settling. Each check waits for the
 * previous one, and nothing runs while the tab is hidden. The callback must be a
 * read or reconciliation; it must never submit a payment.
 */
export function useStatusPolling(active: boolean, intervalMs: number, check: () => Promise<void>) {
  const latest = useRef(check);
  latest.current = check;
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => { timer = setTimeout(() => { void tick(); }, intervalMs); };
    async function tick() {
      if (stopped) return;
      try {
        if (!document.hidden) await latest.current();
      } catch {
        // The manual refresh surfaces errors; the next check simply tries again.
      }
      if (!stopped) schedule();
    }
    schedule();
    return () => { stopped = true; clearTimeout(timer); };
  }, [active, intervalMs]);
}
