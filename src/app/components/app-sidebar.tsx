"use client";

import Link from "next/link";
import { ArrowDownLeft, Clock, KeyRound, LogOut, MessageCircle, Send, Settings, Users } from "lucide-react";

import type { WorkspaceView } from "./use-hash-view";
import { prefillPayment } from "./prefill-payment";

const NAV = [
  { label: "Home", view: "composer", icon: MessageCircle },
  { label: "Activity", view: "activity", icon: Clock },
  { label: "Agent Pass", view: "agent-pass", icon: KeyRound },
  { label: "Contacts", view: "contacts", icon: Users },
] as const satisfies readonly { label: string; view: WorkspaceView; icon: unknown }[];

export function AppSidebar({
  view,
  username,
  onReceive,
  onSignOut,
}: {
  readonly view: WorkspaceView;
  readonly username: string | null;
  readonly onReceive: () => void;
  readonly onSignOut: () => Promise<void>;
}) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <a className="wordmark" href="#composer" aria-label="Telya home">Telya<span aria-hidden="true">.</span></a>
        <span className="testnet-tag">Testnet</span>
      </div>
      <nav aria-label="Primary">
        {NAV.map(({ label, view: target, icon: Icon }) => (
          <a key={target} href={`#${target}`} className={view === target ? "active" : ""}
            aria-current={view === target ? "page" : undefined}>
            <Icon aria-hidden="true" />{label}
          </a>
        ))}
      </nav>
      <div className="sidebar-group" role="group" aria-label="Move money">
        <p>Move money</p>
        <button type="button" onClick={() => prefillPayment("Send 1 USDC to @")}><Send aria-hidden="true" />Send</button>
        <button type="button" onClick={onReceive}><ArrowDownLeft aria-hidden="true" />Receive</button>
      </div>
      <div className="sidebar-account">
        <Link href="/onboarding">
          <span className="account-mark" aria-hidden="true">{(username ?? "t").slice(0, 2).toUpperCase()}</span>
          <span><strong>{username ? `@${username}` : "Your account"}</strong><small>Account and wallets</small></span>
          <Settings aria-hidden="true" />
        </Link>
        <button type="button" className="icon-button" onClick={() => { void onSignOut(); }} aria-label="Sign out">
          <LogOut aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
