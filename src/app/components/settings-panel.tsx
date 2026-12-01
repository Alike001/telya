"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";
import { ChevronRight, Play } from "lucide-react";

import type { AccountSummary } from "../account-summary";
import { authenticatedFetch } from "../authenticated-fetch";
import { forgetAllAgentKeys } from "./agent-key-store";
import { CopyAddress } from "./receive-card";
import { goToSignIn } from "../sign-in";
import { parseSavedChats, parseSavedMessages } from "../../domain/chat-history";
import { speakResponse } from "../../voice/speech-response";
import { usePreferences } from "./preferences";

const SERVICES: Record<string, string> = {
  records: "Telya records", stellar: "Stellar Testnet", base: "Base Sepolia", circle: "Circle", assistant: "AI assistant",
};

export function SettingsPanel({ active, account, onSignOut }: {
  readonly active: boolean;
  readonly account: AccountSummary | null;
  readonly onSignOut: () => Promise<void>;
}) {
  const { ready, authenticated, user, getAccessToken } = usePrivy();
  const [preferences, change] = usePreferences();
  const [voices, setVoices] = useState<readonly SpeechSynthesisVoice[]>([]);
  const [status, setStatus] = useState<readonly { id: string; ok: boolean; ms: number }[] | null>(null);
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const email: string | null = user?.email?.address ?? null;

  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech) return;
    const load = () => setVoices(speech.getVoices());
    load();
    speech.addEventListener?.("voiceschanged", load);
    return () => speech.removeEventListener?.("voiceschanged", load);
  }, []);

  useEffect(() => {
    if (!active) return;
    let current = true;
    setStatus(null);
    void fetch("/api/status", { cache: "no-store" })
      .then(async (response) => response.ok ? (await response.json() as { checks: { id: string; ok: boolean; ms: number }[] }).checks : [])
      .catch(() => []).then((checks) => { if (current) setStatus(checks); });
    return () => { current = false; };
  }, [active]);

  async function exportChats() {
    setNotice("Preparing your chats…");
    try {
      const list = await authenticatedFetch("/api/conversations?limit=100", { cache: "no-store" }, getAccessToken);
      const chats = list.ok ? parseSavedChats(await list.json()) : null;
      if (!chats) throw new Error();
      const all = [];
      for (const chat of chats) {
        const response = await authenticatedFetch(`/api/conversations?id=${chat.id}&limit=200`, { cache: "no-store" }, getAccessToken);
        const messages = response.ok ? parseSavedMessages(await response.json()) : null;
        if (!messages) throw new Error();
        all.push({ ...chat, messages: messages.map(({ role, content }) => ({ role, content })) });
      }
      const url = URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: "application/json" }));
      const anchor = Object.assign(document.createElement("a"), { href: url, download: "telya-chats.json" });
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNotice(`${all.length} ${all.length === 1 ? "chat" : "chats"} exported.`);
    } catch {
      setNotice("Your chats couldn’t be exported. Please try again.");
    }
  }

  async function deleteChats() {
    setConfirmDelete(false);
    try {
      const response = await authenticatedFetch("/api/conversations?all=true", { method: "DELETE" }, getAccessToken);
      if (!response.ok) throw new Error();
      const { deleted, kept } = await response.json() as { deleted: number; kept: number };
      setNotice(`${deleted} deleted.${kept > 0 ? ` ${kept} kept because they belong to a payment.` : ""}`);
      window.dispatchEvent(new Event("telya:chats-cleared"));
    } catch {
      setNotice("Your chats couldn’t be deleted. Please try again.");
    }
  }

  const toggle = (label: string, detail: string, key: "hideBalances" | "speakReplies" | "speakFirst" | "anyLanguage") => (
    <label className="setting"><span><strong>{label}</strong><small>{detail}</small></span>
      <input type="checkbox" role="switch" checked={preferences[key]} onChange={(event) => change({ [key]: event.target.checked })} /></label>
  );

  return (
    <div className="settings">
      <h1>Settings</h1>
      <section aria-label="Profile" className="profile">
        <span className="account-mark" aria-hidden="true">{(account?.username ?? "t").slice(0, 2).toUpperCase()}</span>
        <div><strong>{account?.username ? `@${account.username}` : authenticated ? "Your account" : "You’re looking around"}</strong>
          <small>{email ?? (authenticated ? "Signed in" : "Sign in to hold and send money")}</small></div>
        {ready && !authenticated && <button type="button" className="button" onClick={() => goToSignIn()}>Sign in</button>}
      </section>

      <h2>Account</h2>
      <section className="setting-group">
        <Link className="setting" href="/onboarding"><span><strong>Account setup</strong><small>Your passkey and username</small></span><ChevronRight aria-hidden="true" /></Link>
        <a className="setting" href="#agent-pass"><span><strong>Agent Pass</strong><small>What an agent may spend, and until when</small></span><ChevronRight aria-hidden="true" /></a>
        <a className="setting" href="#contacts"><span><strong>People</strong><small>People you pay</small></span><ChevronRight aria-hidden="true" /></a>
      </section>

      {account?.stellarAddress && <>
        <h2>Addresses</h2>
        <section className="setting-group">
          {account.username && <CopyAddress label="Username" value={`@${account.username}`} />}
          <CopyAddress label="Stellar" value={account.stellarAddress} />
          {account.baseAddress && <CopyAddress label="Base" value={account.baseAddress} />}
        </section>
      </>}

      <h2>Voice</h2>
      <section className="setting-group">
        {toggle("Speak replies", "Read answers aloud when you talk to Telya", "speakReplies")}
        {toggle("I speak other languages", "Keep this off for English and Nigerian Pidgin", "anyLanguage")}
        {toggle("Telya speaks first", "Say hello when voice opens", "speakFirst")}
        <div className="setting"><span><strong>Voice</strong><small>{voices.length > 0 ? "From your browser and device" : "Your browser offers no voices"}</small></span>
          <span className="setting-control">
            <select aria-label="Voice" value={preferences.voiceName} disabled={voices.length === 0} onChange={(event) => change({ voiceName: event.target.value })}>
              <option value="">Default</option>
              {voices.map((voice) => <option key={voice.voiceURI} value={voice.name}>{voice.name}</option>)}
            </select>
            <button type="button" className="icon-button" aria-label="Hear this voice"
              onClick={() => { void speakResponse("Hi, I’m Telya. Who would you like to pay?", preferences).catch(() => setNotice("This browser can’t speak.")); }}><Play aria-hidden="true" /></button>
          </span></div>
        <div className="setting" role="group" aria-label="Speaking speed"><span><strong>Speaking speed</strong></span>
          <span className="segments">{([["Relaxed", 0.85], ["Normal", 1], ["Brisk", 1.2]] as const).map(([label, rate]) => (
            <button key={label} type="button" aria-pressed={preferences.rate === rate} onClick={() => change({ rate })}>{label}</button>))}</span></div>
      </section>

      <h2>Privacy</h2>
      <section className="setting-group">
        {toggle("Hide balances", "Cover amounts on the home screen of this device", "hideBalances")}
        {authenticated && <>
          <button type="button" className="setting" onClick={() => { void exportChats(); }}><span><strong>Export chats</strong><small>Download everything you and Telya said</small></span></button>
          {confirmDelete
            ? <div className="setting"><span><strong>Delete every chat?</strong><small>Chats that made a payment are kept with its record.</small></span>
                <span className="setting-control"><button type="button" className="button quiet" onClick={() => setConfirmDelete(false)}>Keep</button><button type="button" className="button danger" onClick={() => { void deleteChats(); }}>Delete</button></span></div>
            : <button type="button" className="setting danger" onClick={() => setConfirmDelete(true)}><span><strong>Delete chats</strong></span></button>}
        </>}
        {notice && <p className="notice" role="status">{notice}</p>}
      </section>

      <h2>Help and trust</h2>
      <section className="setting-group">
        <Link className="setting" href="/docs"><span><strong>Documentation</strong><small>How everything works</small></span><ChevronRight aria-hidden="true" /></Link>
        <Link className="setting" href="/docs/safety"><span><strong>What Telya can and can’t do</strong><small>Limits that hold even if the AI is wrong</small></span><ChevronRight aria-hidden="true" /></Link>
        <a className="setting" href="https://github.com/Alike001/telya/issues/new" target="_blank" rel="noreferrer"><span><strong>Report a problem</strong><small>Opens GitHub. Never share a passkey or key.</small></span><ChevronRight aria-hidden="true" /></a>
        <div className="setting-status" aria-live="polite">
          <strong>{status === null ? "Checking services…" : status.length === 0 ? "Status is unavailable" : status.every((item) => item.ok) ? "Everything is working" : "Some services have a problem"}</strong>
          {status?.map((item) => <p key={item.id}><span className={item.ok ? "up" : "down"} aria-hidden="true" />{SERVICES[item.id] ?? item.id}<small>{item.ok ? `Working, ${item.ms} ms` : "Not working"}</small></p>)}
        </div>
      </section>
      {authenticated && <p className="sign-out-note">Signing out removes the agent’s key from this device. Your money and passkey are safe.</p>}
      {authenticated && <button type="button" className="button quiet sign-out" onClick={() => { void forgetAllAgentKeys().then(onSignOut); }}>Sign out</button>}
    </div>
  );
}
