"use client";

import { useEffect, useRef, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { X } from "lucide-react";

import { parseAccountSummary, type AccountSummary } from "../account-summary";
import { authenticatedFetch } from "../authenticated-fetch";
import { goToSignIn } from "../sign-in";
import { AccountToolsPanel } from "./account-tools-panel";
import { AppBar } from "./app-bar";
import { ConversationalHome } from "./conversational-home";
import { LinePanel } from "./line-panel";
import { PaymentActivityPanel } from "./payment-activity-panel";
import { ReceiveCard } from "./receive-card";
import { SettingsPanel } from "./settings-panel";
import { useBaseWallet } from "./use-base-wallet";
import { useHashView } from "./use-hash-view";

/**
 * Every view stays mounted: the Agent Pass key lives only in memory, and a
 * payment being watched must survive moving between tabs.
 */
export function Workspace({ onSignOut }: { readonly onSignOut: () => Promise<void> }) {
  const view = useHashView();
  const { ready, authenticated, getAccessToken, user } = usePrivy();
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

  const base = useBaseWallet(account !== null, account?.baseAddress ?? null, (address) => {
    setAccount((current) => current ? { ...current, baseAddress: address } : current);
    window.dispatchEvent(new Event("telya:wallet-linked"));
  });
  const openReceive = () => {
    if (ready && !authenticated) goToSignIn();
    else receiveRef.current?.showModal();
  };
  const talk = () => {
    window.location.hash = "composer";
    setTimeout(() => window.dispatchEvent(new Event("telya:talk")), 60);
  };
  return (
    <div className="app">
      <AppBar view={view} username={account?.username ?? null} signedIn={!ready || authenticated} onSignIn={() => goToSignIn()} onTalk={talk} />
      <main className="app-main">
        <section hidden={view !== "composer"} aria-label="Pay" className="platform">
          <ConversationalHome username={account?.username ?? null} onReceive={openReceive} onLinkBase={base.link} linkingBase={base.busy} />
          <LinePanel active={view === "composer"} username={account?.username ?? null} stellarAddress={account?.stellarAddress ?? null}
            baseAddress={account?.baseAddress ?? null} onReceive={openReceive} onLinkBase={base.link} linking={base.busy} linkProblem={base.problem} />
        </section>
        <section hidden={view !== "activity"} aria-label="Activity" className="page"><PaymentActivityPanel active={view === "activity"} /></section>
        <AccountToolsPanel view={view} />
        <section hidden={view !== "settings"} aria-label="Settings" className="page">
          <SettingsPanel active={view === "settings"} account={account} onSignOut={onSignOut} />
        </section>
      </main>
      <dialog ref={receiveRef} className="receive-dialog" aria-label="Receive USDC"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <button type="button" className="icon-button receive-close" onClick={() => receiveRef.current?.close()} aria-label="Close"><X aria-hidden="true" /></button>
        <ReceiveCard address={account?.stellarAddress ?? null} username={account?.username ?? null} />
      </dialog>
    </div>
  );
}
