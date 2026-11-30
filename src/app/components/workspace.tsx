"use client";

import { useEffect, useRef, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { X } from "lucide-react";

import { parseAccountSummary, type AccountSummary } from "../account-summary";
import { authenticatedFetch } from "../authenticated-fetch";
import { AccountToolsPanel } from "./account-tools-panel";
import { AppSidebar } from "./app-sidebar";
import { ConversationalHome } from "./conversational-home";
import { MobileBottomDock } from "./mobile-bottom-dock";
import { PaymentActivityPanel } from "./payment-activity-panel";
import { ReceiveCard } from "./receive-card";
import { SettingsPanel } from "./settings-panel";
import { useHashView } from "./use-hash-view";

/**
 * Every view stays mounted: the Agent Pass key lives only in memory, and a
 * payment being watched must survive moving between tabs.
 */
export function Workspace({ onSignOut }: { readonly onSignOut: () => Promise<void> }) {
  const view = useHashView();
  const { ready, authenticated, login, getAccessToken, user } = usePrivy();
  const userId: string | undefined = user?.id;
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const receiveRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    setAccount(null);
    if (!ready || !authenticated) return;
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
  }, [authenticated, getAccessToken, ready, userId]);

  const openReceive = () => {
    if (ready && !authenticated) login();
    else receiveRef.current?.showModal();
  };
  const talk = () => {
    window.location.hash = "composer";
    setTimeout(() => window.dispatchEvent(new Event("telya:talk")), 60);
  };
  return (
    <div className="workspace">
      <AppSidebar view={view} username={account?.username ?? null}
        signedIn={!ready || authenticated} onSignIn={login} onTalk={talk} onReceive={openReceive} onSignOut={onSignOut} />
      <div className="workspace-body">
        <header className="mobile-top">
          <a className="wordmark" href="#composer" aria-label="Telya home">Telya<span aria-hidden="true">.</span></a>
          <span className="testnet-tag">Testnet</span>
          {ready && !authenticated
            ? <button type="button" className="button" onClick={login}>Sign in</button>
            : <a href="#settings" className="text-link">{account?.username ? `@${account.username}` : "Settings"}</a>}
        </header>
        <main className="workspace-main" id="top">
          <section hidden={view !== "composer"} aria-label="Home">
            <ConversationalHome username={account?.username ?? null} onReceive={openReceive} />
          </section>
          <section hidden={view !== "activity"} aria-label="Activity">
            <PaymentActivityPanel active={view === "activity"} />
          </section>
          <AccountToolsPanel view={view} />
          <section hidden={view !== "settings"} aria-label="Settings">
            <SettingsPanel active={view === "settings"} account={account} onSignOut={onSignOut} />
          </section>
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
