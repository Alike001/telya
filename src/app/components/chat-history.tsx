"use client";

import { useEffect, useRef, useState } from "react";
import { Search, Trash2, X } from "lucide-react";

import { matchChats, parseSavedChats, type SavedChat } from "../../domain/chat-history";
import type { AuthenticatedRequest } from "./conversation-payment-execution";

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function ChatHistory({ open, currentId, request, onOpen, onDeleted, onClose }: {
  readonly open: boolean;
  readonly currentId: string | null;
  readonly request: () => Promise<AuthenticatedRequest>;
  readonly onOpen: (id: string) => void;
  readonly onDeleted: (id: string) => void;
  readonly onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [chats, setChats] = useState<readonly SavedChat[] | null>(null);
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState("");
  const requestRef = useRef(request);
  requestRef.current = request;

  useEffect(() => {
    if (!open) { dialogRef.current?.close(); return; }
    dialogRef.current?.showModal();
    let active = true;
    setProblem("");
    void (async () => {
      try {
        const response = await (await requestRef.current())("/api/conversations?limit=100", { cache: "no-store" });
        const parsed = response.ok ? parseSavedChats(await response.json()) : null;
        if (!parsed) throw new Error();
        if (active) setChats(parsed);
      } catch {
        if (active) setProblem("Your chats can’t be loaded right now.");
      }
    })();
    return () => { active = false; };
  }, [open]);

  async function remove(id: string) {
    setProblem("");
    try {
      const response = await (await requestRef.current())(`/api/conversations?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (response.status === 409) { setProblem("This chat made a payment, so it is kept with that payment’s record."); return; }
      if (!response.ok) throw new Error();
      setChats((list) => list?.filter((chat) => chat.id !== id) ?? null);
      onDeleted(id);
    } catch {
      setProblem("That chat couldn’t be deleted. Please try again.");
    }
  }

  const shown = matchChats(chats ?? [], query);
  return (
    <dialog ref={dialogRef} className="drawer" aria-label="Your chats" onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="drawer-inner">
        <header><h2>Your chats</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X aria-hidden="true" /></button></header>
        <label className="search-field"><Search aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your chats" aria-label="Search your chats" /></label>
        {problem && <p className="notice" role="alert">{problem}</p>}
        {chats === null && !problem && <p className="muted" role="status">Loading…</p>}
        {chats !== null && shown.length === 0 && <p className="muted">{query ? "No chat matches that." : "Your chats are saved here as you talk to Telya."}</p>}
        <ul>
          {shown.map((chat) => (
            <li key={chat.id} className={chat.id === currentId ? "current" : ""}>
              <button type="button" onClick={() => onOpen(chat.id)}><strong>{chat.title}</strong><small>{when(chat.updatedAt)}</small></button>
              <button type="button" className="icon-button" onClick={() => { void remove(chat.id); }} aria-label={`Delete chat: ${chat.title}`}><Trash2 aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
