"use client";

import { ArrowDownLeft, Clock, KeyRound, LogOut, MessageCircle, Send, Settings, Users } from "lucide-react";

import type { WorkspaceView } from "./use-hash-view";
import { prefillPayment } from "./prefill-payment";

const NAV = [
  { label: "Home", view: "composer", icon: MessageCircle },
  { label: "Activity", view: "activity", icon: Clock },
  { label: "Agent Pass", view: "agent-pass", icon: KeyRound },
  { label: "Contacts", view: "contacts", icon: Users },
  { label: "Settings", view: "settings", icon: Settings },
] as const satisfies readonly { label: string; view: WorkspaceView; icon: unknown }[];

export function AppSidebar({
  view,
  username,
  signedIn,
  onSignIn,
  onTalk,
  onReceive,
  onSignOut,
}: {
  readonly view: WorkspaceView;
  readonly username: string | null;
  readonly signedIn: boolean;
  readonly onSignIn: () => void;
  readonly onTalk: () => void;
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
      <button type="button" className="sidebar-talk" onClick={onTalk}><span className="mini-orb" aria-hidden="true" />Talk to Telya</button>
      <div className="sidebar-group" role="group" aria-label="Move money">
        <p>Move money</p>
        <button type="button" onClick={() => prefillPayment("Send 1 USDC to @")}><Send aria-hidden="true" />Send</button>
        <button type="button" onClick={onReceive}><ArrowDownLeft aria-hidden="true" />Receive</button>
      </div>
      {!signedIn ? <button type="button" className="button sidebar-signin" onClick={onSignIn}>Sign in</button> : <div className="sidebar-account">
        <a href="#settings">
          <span className="account-mark" aria-hidden="true">{(username ?? "t").slice(0, 2).toUpperCase()}</span>
          <span><strong>{username ? `@${username}` : "Your account"}</strong><small>Settings</small></span>
        </a>
        <button type="button" className="icon-button" onClick={() => { void onSignOut(); }} aria-label="Sign out">
          <LogOut aria-hidden="true" />
        </button>
      </div>}
    </aside>
  );
}
