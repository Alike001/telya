"use client";

import { Clock, MessageCircle, Settings, ShieldCheck, Users } from "lucide-react";

import { Logo } from "./logo";
import type { WorkspaceView } from "./use-hash-view";

export const VIEWS = [
  { view: "composer", label: "Chat", icon: MessageCircle },
  { view: "activity", label: "Activity", icon: Clock },
  { view: "agent-pass", label: "Agent Pass", icon: ShieldCheck },
  { view: "contacts", label: "People", icon: Users },
] as const satisfies readonly { view: WorkspaceView; label: string; icon: unknown }[];

export function TopBar({ view, username, signedIn, onSignIn }: {
  readonly view: WorkspaceView;
  readonly username: string | null;
  readonly signedIn: boolean;
  readonly onSignIn: () => void;
}) {
  return (
    <header className="top">
      <a href="/" aria-label="About Telya"><Logo /></a>
      <nav aria-label="Primary">
        {VIEWS.map((item) => (
          <a key={item.view} href={`#${item.view}`} aria-current={view === item.view ? "page" : undefined}>
            <item.icon aria-hidden="true" /><span>{item.label}</span>
          </a>
        ))}
      </nav>
      <div className="top-you">
        <span className="test-tag">Test money</span>
        {signedIn
          ? <a href="#settings" aria-current={view === "settings" ? "page" : undefined} aria-label="Settings">
              {username ? <span className="avatar" aria-hidden="true">{username.slice(0, 1).toUpperCase()}</span> : <Settings aria-hidden="true" />}</a>
          : <button type="button" className="button" onClick={onSignIn}>Sign in</button>}
      </div>
    </header>
  );
}
