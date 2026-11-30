"use client";

import { ArrowLeftRight, Clock, KeyRound, Users } from "lucide-react";

import type { WorkspaceView } from "./use-hash-view";

type DockTab = {
  readonly id: WorkspaceView;
  readonly label: string;
  readonly href: string;
  readonly icon: React.ComponentType<{ className?: string }>;
};

export const DOCK_TABS: readonly DockTab[] = [
  { id: "composer", label: "Pay", href: "#composer", icon: ArrowLeftRight },
  { id: "activity", label: "Activity", href: "#activity", icon: Clock },
  { id: "agent-pass", label: "Agent Pass", href: "#agent-pass", icon: KeyRound },
  { id: "contacts", label: "Contacts", href: "#contacts", icon: Users },
];

export function MobileBottomDock({ view }: { readonly view: WorkspaceView }) {
  return (
    <nav className="app-dock" aria-label="Primary, mobile">
      {DOCK_TABS.map((tab) => {
        const Icon = tab.icon;
        return (
          <a
            key={tab.id}
            href={tab.href}
            className={view === tab.id ? "active" : ""}
            aria-current={view === tab.id ? "page" : undefined}
          >
            <Icon aria-hidden="true" />
            <span>{tab.label}</span>
          </a>
        );
      })}
    </nav>
  );
}
