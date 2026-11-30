"use client";

import Link from "next/link";
import { LogOut } from "lucide-react";

import type { WorkspaceView } from "./use-hash-view";

const NAV_ITEMS: readonly { readonly label: string; readonly view: WorkspaceView }[] = [
  { label: "Pay", view: "composer" },
  { label: "Activity", view: "activity" },
  { label: "Agent Pass", view: "agent-pass" },
  { label: "Contacts", view: "contacts" },
];

export function SiteHeader({
  view,
  onSignOut,
}: {
  readonly view: WorkspaceView;
  readonly onSignOut: () => Promise<void>;
}) {
  return (
    <header className="app-header">
      <div className="shell app-header-inner">
        <a className="wordmark" href="#composer" aria-label="Telya home">
          Telya<span aria-hidden="true">.</span>
        </a>
        <nav className="app-nav" aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.view}
              href={`#${item.view}`}
              className={view === item.view ? "active" : ""}
              aria-current={view === item.view ? "page" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="app-header-actions">
          <span className="testnet-tag">Testnet</span>
          <Link href="/onboarding" className="text-link">Account</Link>
          <button type="button" className="icon-button" onClick={() => { void onSignOut(); }} aria-label="Sign out">
            <LogOut aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
