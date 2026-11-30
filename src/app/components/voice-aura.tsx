"use client";

import { useEffect, useRef } from "react";

export type VoicePhase = "starting" | "listening" | "thinking" | "speaking" | "muted" | "error";

/** Soft light that moves with your voice, then with Telya's. */
export function VoiceAura({ phase, level }: { readonly phase: VoicePhase; readonly level: { current: number } }) {
  const ref = useRef<HTMLDivElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let energy = 0;
    const tick = (time: number) => {
      const state = phaseRef.current;
      const target = state === "listening" ? level.current
        : state === "speaking" ? 0.45 + 0.25 * Math.sin(time / 140) + 0.12 * Math.sin(time / 61)
        : state === "thinking" ? 0.25 + 0.12 * Math.sin(time / 380) : 0;
      energy += (target - energy) * 0.14;
      ref.current?.style.setProperty("--energy", energy.toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [level]);
  return <div ref={ref} className={`aura ${phase}`} aria-hidden="true"><i /><i /><i /></div>;
}
