"use client";

import { useEffect, useRef, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { X } from "lucide-react";

import { parseAccountSummary, type AccountSummary } from "../account-summary";
import { authenticatedFetch } from "../authenticated-fetch";
import { goToSignIn } from "../sign-in";
import { AccountToolsPanel } from "./account-tools-panel";
import { ConversationalHome } from "./conversational-home";
import { DemoActivity, DemoPassPanel, DemoPeople } from "./demo-panels";
import { MovingBanner } from "./moving-banner";
import { PaymentActivityPanel } from "./payment-activity-panel";
import { ReceiveCard } from "./receive-card";
import { SettingsPanel } from "./settings-panel";
import { TopBar } from "./top-bar";
import { useBaseWallet } from "./use-base-wallet";
import { useHashView } from "./use-hash-view";

/**
 * Every view stays mounted: an Agent Pass may be in use, and a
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
  const guest = ready && !authenticated;
  const openReceive = () => {
    if (ready && !authenticated) goToSignIn();
    else receiveRef.current?.showModal();
  };
  return (
    <div className="app">
      <TopBar view={view} username={account?.username ?? null} signedIn={!ready || authenticated} onSignIn={() => goToSignIn()} />
      <main className="app-main">
        <section hidden={view !== "composer"} aria-label="Chat" className="chat-view">
          <div className="chat-column">
            <MovingBanner active={view === "composer"} />
            {base.problem && <p className="problem" role="alert">{base.problem}</p>}
            <ConversationalHome stellarAddress={account?.stellarAddress ?? null} baseAddress={account?.baseAddress ?? null} username={account?.username ?? null} hasAccount={!authenticated || account === null || account.stellarAddress !== null}
              onReceive={openReceive} onLinkBase={base.link} linkingBase={base.busy} />
          </div>
        </section>
        <section hidden={view !== "activity"} aria-label="Activity" className="page">{guest ? <DemoActivity /> : <PaymentActivityPanel active={view === "activity"} />}</section>
        {guest ? <><section hidden={view !== "contacts"} aria-label="People" className="page"><DemoPeople /></section><section hidden={view !== "agent-pass"} aria-label="Agent Pass" className="page"><DemoPassPanel /></section></> : <AccountToolsPanel view={view} />}
        <section hidden={view !== "settings"} aria-label="Settings" className="page">
          <SettingsPanel active={view === "settings"} account={account} onSignOut={onSignOut} />
        </section>
      </main>
      <dialog ref={receiveRef} className="receive-dialog" aria-label="Receive USDC"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <button type="button" className="icon-button receive-close" onClick={() => receiveRef.current?.close()} aria-label="Close"><X aria-hidden="true" /></button>
        <ReceiveCard address={account?.stellarAddress ?? null} baseAddress={account?.baseAddress ?? null} username={account?.username ?? null} onLinkBase={() => { receiveRef.current?.close(); base.link(); }} onDone={() => receiveRef.current?.close()} />
      </dialog>
    </div>
  );
}
