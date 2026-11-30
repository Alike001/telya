"use client";

import { useEffect, useRef } from "react";

export type TrackPhase = "starting" | "listening" | "thinking" | "speaking" | "muted" | "error";

/** Your voice and Telya's, drawn as two tracks that bend with the sound. */
export function VoiceTracks({ phase, level }: { readonly phase: TrackPhase; readonly level: { current: number } }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let energy = 0;
    const draw = (time: number) => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
      if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const state = phaseRef.current;
      const target = state === "listening" ? 0.06 + level.current
        : state === "speaking" ? 0.42 + 0.22 * Math.sin(time / 130) + 0.12 * Math.sin(time / 57)
        : state === "thinking" ? 0.16 : 0.02;
      energy += (target - energy) * 0.16;
      const quiet = state === "muted" || state === "error";
      const colors = quiet ? ["#6b7078", "#4b5058"] : ["#ffc400", "#4d74ff"];
      const thick = Math.max(9, Math.min(18, width / 70));
      const speed = still ? 0 : time / (state === "thinking" ? 260 : 420);
      const half = height / 2;
      colors.forEach((color, track) => {
        const leads = (state === "listening" && track === 0) || (state === "speaking" && track === 1);
        const swing = height * 0.4 * energy * (leads ? 1 : state === "thinking" ? 1 : 0.4);
        const rest = (track === 0 ? -1 : 1) * thick * 1.05;
        context.beginPath();
        for (let x = -thick; x <= width + thick; x += 6) {
          const along = x / width;
          const envelope = Math.sin(Math.PI * Math.min(1, Math.max(0, along)));
          const wave = Math.sin(along * 7 - speed + track * 1.9) * 0.65 + Math.sin(along * 13 + speed * 1.4) * 0.35;
          const y = half + rest + wave * swing * envelope;
          if (x === -thick) context.moveTo(x, y); else context.lineTo(x, y);
        }
        context.strokeStyle = color;
        context.lineWidth = thick;
        context.lineJoin = "round";
        context.stroke();
      });
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [level, phase]);

  return <canvas ref={canvasRef} className="voice-tracks" aria-hidden="true" />;
}
