"use client";

import { AccountToolsPanel } from "./account-tools-panel";
import { ConversationalHome } from "./conversational-home";
import { MobileBottomDock } from "./mobile-bottom-dock";
import { PaymentActivityPanel } from "./payment-activity-panel";
import { SiteHeader } from "./site-header";
import { useHashView } from "./use-hash-view";

/**
 * Every view stays mounted: the Agent Pass key lives only in memory, and a
 * payment being watched must survive moving between tabs.
 */
export function Workspace({ onSignOut }: { readonly onSignOut: () => Promise<void> }) {
  const view = useHashView();
  return (
    <div className="workspace">
      <SiteHeader view={view} onSignOut={onSignOut} />
      <main className="workspace-main shell" id="top">
        <section hidden={view !== "composer"} aria-label="Pay">
          <ConversationalHome />
        </section>
        <section hidden={view !== "activity"} aria-label="Activity">
          <PaymentActivityPanel active={view === "activity"} />
        </section>
        <AccountToolsPanel view={view} />
      </main>
      <MobileBottomDock view={view} />
    </div>
  );
}
