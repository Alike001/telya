"use client";

import { AudioLines, Clock, MessageSquare, Settings, TicketCheck, Users } from "lucide-react";

import { Logo } from "./logo";
import type { WorkspaceView } from "./use-hash-view";

export const VIEWS = [
  { view: "composer", label: "Pay", icon: MessageSquare },
  { view: "activity", label: "Activity", icon: Clock },
  { view: "agent-pass", label: "Agent Pass", icon: TicketCheck },
  { view: "contacts", label: "Contacts", icon: Users },
  { view: "settings", label: "Settings", icon: Settings },
] as const satisfies readonly { view: WorkspaceView; label: string; icon: unknown }[];

/** A station sign: where you are, and where you can go. */
export function AppBar({ view, username, signedIn, onSignIn, onTalk }: {
  readonly view: WorkspaceView;
  readonly username: string | null;
  readonly signedIn: boolean;
  readonly onSignIn: () => void;
  readonly onTalk: () => void;
}) {
  return (
    <header className="sign">
      <div className="sign-inner">
        <a href="/" aria-label="About Telya"><Logo /></a>
        <span className="sign-tag">Testnet</span>
        <nav aria-label="Primary">
          {VIEWS.map((item) => (
            <a key={item.view} href={`#${item.view}`} aria-current={view === item.view ? "page" : undefined}>
              <item.icon aria-hidden="true" /><span>{item.label}</span>
            </a>
          ))}
        </nav>
        <button type="button" className="sign-talk" onClick={onTalk}><AudioLines aria-hidden="true" />Talk</button>
        {signedIn
          ? <a className="sign-you" href="#settings">{username ? `@${username}` : "Account"}</a>
          : <button type="button" className="sign-you" onClick={onSignIn}>Sign in</button>}
      </div>
    </header>
  );
}
