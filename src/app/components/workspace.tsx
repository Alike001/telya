"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";
import { LogOut, X } from "lucide-react";

import { parseAccountSummary, type AccountSummary } from "../account-summary";
import { authenticatedFetch } from "../authenticated-fetch";
import { AccountToolsPanel } from "./account-tools-panel";
import { AppSidebar } from "./app-sidebar";
import { ConversationalHome } from "./conversational-home";
import { MobileBottomDock } from "./mobile-bottom-dock";
import { PaymentActivityPanel } from "./payment-activity-panel";
import { ReceiveCard } from "./receive-card";
import { useHashView } from "./use-hash-view";

/**
 * Every view stays mounted: the Agent Pass key lives only in memory, and a
 * payment being watched must survive moving between tabs.
 */
export function Workspace({ onSignOut }: { readonly onSignOut: () => Promise<void> }) {
  const view = useHashView();
  const { getAccessToken, user } = usePrivy();
  const userId: string | undefined = user?.id;
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const receiveRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    setAccount(null);
    void (async () => {
      try {
        const response = await authenticatedFetch("/api/account", { cache: "no-store" }, getAccessToken);
        const summary = response.ok ? parseAccountSummary(await response.json()) : null;
        if (active) setAccount(summary);
      } catch {
        if (active) setAccount(null);
      }
    })();
    return () => { active = false; };
  }, [getAccessToken, userId]);

  const openReceive = () => receiveRef.current?.showModal();
  return (
    <div className="workspace">
      <AppSidebar view={view} username={account?.username ?? null} onReceive={openReceive} onSignOut={onSignOut} />
      <div className="workspace-body">
        <header className="mobile-top">
          <a className="wordmark" href="#composer" aria-label="Telya home">Telya<span aria-hidden="true">.</span></a>
          <span className="testnet-tag">Testnet</span>
          <Link href="/onboarding" className="text-link">{account?.username ? `@${account.username}` : "Account"}</Link>
          <button type="button" className="icon-button" onClick={() => { void onSignOut(); }} aria-label="Sign out">
            <LogOut aria-hidden="true" />
          </button>
        </header>
        <main className="workspace-main" id="top">
          <section hidden={view !== "composer"} aria-label="Home">
            <ConversationalHome username={account?.username ?? null} onReceive={openReceive} />
          </section>
          <section hidden={view !== "activity"} aria-label="Activity">
            <PaymentActivityPanel active={view === "activity"} />
          </section>
          <AccountToolsPanel view={view} />
        </main>
      </div>
      <MobileBottomDock view={view} />
      <dialog ref={receiveRef} className="receive-dialog" aria-label="Receive USDC"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <button type="button" className="icon-button receive-close" onClick={() => receiveRef.current?.close()} aria-label="Close">
          <X aria-hidden="true" />
        </button>
        <ReceiveCard address={account?.stellarAddress ?? null} username={account?.username ?? null} />
      </dialog>
    </div>
  );
}
