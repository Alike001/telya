"use client";

import { useCallback, useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { Plus } from "lucide-react";

import { parseSavedChats, type SavedChat } from "../../domain/chat-history";
import { authenticatedFetch } from "../authenticated-fetch";

/** Saved chats stay in view. They are kept until the person deletes them. */
export function RecentChats() {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [chats, setChats] = useState<readonly SavedChat[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!ready || !authenticated) return;
    const response = await authenticatedFetch("/api/conversations?limit=30", { cache: "no-store" }, getAccessToken);
    const parsed = response.ok ? parseSavedChats(await response.json()) : null;
    if (parsed) setChats(parsed);
  }, [authenticated, getAccessToken, ready]);
  useEffect(() => {
    setChats([]);
    const changed = (event: Event) => {
      setCurrent((event as CustomEvent<string | null>).detail ?? null);
      void load().catch(() => undefined);
    };
    void load().catch(() => undefined);
    window.addEventListener("telya:chat-changed", changed);
    return () => window.removeEventListener("telya:chat-changed", changed);
  }, [load]);
  if (!ready || !authenticated) return <aside className="recents" />;
  return (
    <aside className="recents" aria-label="Your chats">
      <button type="button" onClick={() => window.dispatchEvent(new Event("telya:new-chat"))}><Plus aria-hidden="true" />New chat</button>
      <ul>{chats.map((chat) => (
        <li key={chat.id}><button type="button" aria-current={chat.id === current ? "true" : undefined}
          onClick={() => window.dispatchEvent(new CustomEvent("telya:open-chat", { detail: chat.id }))}>{chat.title}</button></li>))}</ul>
    </aside>
  );
}
