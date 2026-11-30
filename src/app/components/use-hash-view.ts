"use client";

import { useEffect, useState } from "react";

export type WorkspaceView = "composer" | "activity" | "agent-pass" | "contacts" | "settings";

export function viewFromHash(hash: string): WorkspaceView {
  const value = hash.replace(/^#/, "");
  return value === "activity" || value === "agent-pass" || value === "contacts" || value === "settings" ? value : "composer";
}

export function useHashView(): WorkspaceView {
  const [view, setView] = useState<WorkspaceView>("composer");
  useEffect(() => {
    const sync = () => {
      setView(viewFromHash(window.location.hash));
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    setView(viewFromHash(window.location.hash));
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return view;
}
