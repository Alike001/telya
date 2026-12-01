"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, Copy, Link2, Mail, MessageCircle, Share2, Undo2, UserPlus } from "lucide-react";
import { Keypair } from "@stellar/stellar-sdk";
import { toDataURL } from "qrcode";

import { claimUrl, forgetLink, readLinks, type ClaimLink } from "../../demo/claim-link";
import { explorerTx, readUsdc, sendFromThrowaway } from "../../demo/throwaway";
import { displayAmount } from "../../domain/pending-payment";
import { payRequestPath, shareOf } from "../../domain/pay-request";
import { tone } from "../../domain/received";
import { BaseLogo, StellarLogo, UsdcLogo } from "./token-logos";

export type ChatCard =
  | { readonly kind: "amount"; readonly to: string }
  | { readonly kind: "person"; readonly amount: string }
  | { readonly kind: "missing"; readonly to: string; readonly amount: string | null }
  | { readonly kind: "request"; readonly to: string; readonly amount: string | null; readonly people: number }
  | { readonly kind: "link"; readonly address: string };

const clean = (value: string) => value.trim().replace(/^@/, "").toLowerCase();

function Face({ name }: { readonly name: string }) {
  return <span className="avatar" data-tone={tone(`@${clean(name)}`)} aria-hidden="true">{clean(name).slice(0, 1).toUpperCase() || "?"}</span>;
}

/** "How much?" answered with something to press, not a paragraph. */
export function AmountCard({ to, balances, disabled, onSay }: {
  readonly to: string;
  readonly balances: { readonly stellar: string | null; readonly base: string | null };
  readonly disabled: boolean;
  readonly onSay: (text: string) => void;
}) {
  const [amount, setAmount] = useState("");
  const both = Number(balances.stellar ?? 0) > 0 && Number(balances.base ?? 0) > 0;
  const [from, setFrom] = useState<"stellar" | "base">(Number(balances.stellar ?? 0) > 0 || !balances.base ? "stellar" : "base");
  const has = from === "stellar" ? balances.stellar : balances.base;
  const ready = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(amount) && Number(amount) > 0;
  const over = ready && has !== null && Number(amount) > Number(has);
  return (
    <form className="chat-card" onSubmit={(event) => { event.preventDefault(); if (ready && !over) onSay(`Send ${amount} USDC from ${from === "stellar" ? "Stellar" : "Base"} to ${to}`); }}>
      <header><Face name={to} /><strong>{to.length > 24 ? `${to.slice(0, 6)}…${to.slice(-4)}` : to}</strong></header>
      <label className="big-amount"><UsdcLogo /><input inputMode="decimal" autoFocus placeholder="0" aria-label="Amount in USDC" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, "").slice(0, 12))} /><span>USDC</span></label>
      <div className="chips">{["1", "5", "10"].map((value) => <button key={value} type="button" onClick={() => setAmount(value)}>{value}</button>)}
        {has && Number(has) > 0 && <button type="button" onClick={() => setAmount(String(Math.floor(Number(has) * 1e6) / 1e6))}>Max</button>}</div>
      {both ? <div className="pick" role="group" aria-label="Pay from">
        <button type="button" aria-pressed={from === "stellar"} onClick={() => setFrom("stellar")}><StellarLogo />{displayAmount(balances.stellar!)}</button>
        <button type="button" aria-pressed={from === "base"} onClick={() => setFrom("base")}><BaseLogo />{displayAmount(balances.base!)}</button>
      </div> : has !== null && <p className="card-note">{from === "stellar" ? <StellarLogo /> : <BaseLogo />}You have {displayAmount(has)} USDC</p>}
      {over && <p className="card-bad" role="alert">That is more than you have there.</p>}
      <button className="button wide" disabled={!ready || over || disabled}>Review{ready ? ` ${amount} USDC` : ""}<ArrowRight aria-hidden="true" /></button>
    </form>
  );
}

export function PersonCard({ amount, people, disabled, onSay }: { readonly amount: string; readonly people: readonly string[]; readonly disabled: boolean; readonly onSay: (text: string) => void }) {
  const [name, setName] = useState("");
  const value = name.trim();
  const ready = /^@?[a-z0-9_]{3,30}$/i.test(value) || /^(?:0x[0-9a-fA-F]{40}|[GC][A-Z2-7]{55})$/.test(value);
  const say = (to: string) => onSay(`Send ${amount === "?" ? "" : `${amount} `}USDC to ${/^(?:0x|[GC][A-Z2-7]{55}$)/.test(to) ? to : `@${clean(to)}`}`);
  return (
    <form className="chat-card" onSubmit={(event) => { event.preventDefault(); if (ready) say(value); }}>
      <header><UsdcLogo /><strong>{amount === "?" ? "Who is it for?" : `${amount} USDC to…`}</strong></header>
      {people.length > 0 && <div className="card-people">{people.slice(0, 4).map((person) => <button key={person} type="button" disabled={disabled} onClick={() => say(person)}><Face name={person} />{person}</button>)}</div>}
      <input className="card-input" placeholder="@username or address" aria-label="Who to pay" value={name} onChange={(event) => setName(event.target.value)} />
      <button className="button wide" disabled={!ready || disabled}>Continue<ArrowRight aria-hidden="true" /></button>
    </form>
  );
}

/** Nobody by that name is not a dead end: they can still be paid. */
export function MissingCard({ to, amount, busy, onLink, onOther }: { readonly to: string; readonly amount: string | null; readonly busy: boolean; readonly onLink: (amount: string) => void; readonly onOther: () => void }) {
  const [value, setValue] = useState(amount ?? "");
  const ready = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(value) && Number(value) > 0;
  return (
    <div className="chat-card">
      <header><Face name={to} /><strong>{/@.+\./.test(to) || !to.startsWith("@") ? `Pay ${to} by link` : `${to} can’t be paid by username yet`}</strong></header>
      <p>Make a link, send it by email, WhatsApp or anywhere, and they claim the money. You can take it back until they do.</p>
      {!amount && <label className="big-amount small"><UsdcLogo /><input inputMode="decimal" placeholder="0" aria-label="Amount in USDC" value={value} onChange={(event) => setValue(event.target.value.replace(/[^\d.]/g, "").slice(0, 12))} /><span>USDC</span></label>}
      <button type="button" className="button wide" disabled={!ready || busy} onClick={() => onLink(value)}><Link2 aria-hidden="true" />{busy ? "Making the link…" : `Pay ${ready ? `${value} USDC ` : ""}by link`}</button>
      <button type="button" className="text-link" onClick={onOther}>Try another username</button>
    </div>
  );
}

/** A paid link: share it, see whether it was claimed, or take the money back. */
export function LinkCard({ link, backTo, onBack }: { readonly link: ClaimLink; readonly backTo: string | null; readonly onBack?: () => void }) {
  const [held, setHeld] = useState<string | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const url = claimUrl(link);
  const text = `I sent you ${displayAmount(link.amount)} USDC with Telya. Claim it here:`;
  useEffect(() => {
    let active = true;
    const load = () => { void readUsdc(link.address).then((value) => { if (active) setHeld(value); }).catch(() => undefined); };
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, 12_000);
    return () => { active = false; clearInterval(timer); };
  }, [link.address]);
  const waiting = Number(held ?? 0) > 0;
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (waiting) setSeen(true); }, [waiting]);
  async function takeBack() {
    if (!backTo || !waiting || busy) return;
    setBusy(true);
    setProblem("");
    try {
      const sent = await sendFromThrowaway(Keypair.fromSecret(link.secret), backTo, held!);
      setDone(sent.hash);
      // Empty and confirmed, so it has nothing left to keep. It leaves after a moment.
      setTimeout(() => forgetLink(link.address), 6_000);
      setHeld("0");
      onBack?.();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "It couldn’t be taken back just now.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="chat-card link-card">
      <header><UsdcLogo /><strong>{displayAmount(link.amount)} USDC for {link.name}</strong></header>
      <p className={`link-state ${waiting ? "open" : ""}`} role="status">{done ? "You took it back." : held === undefined ? "Checking the link…" : waiting ? "Waiting to be claimed" : seen ? <><Check aria-hidden="true" />Claimed</> : "No money in this link"}</p>
      {waiting && <>
        <div className="link-do">
          <button type="button" onClick={() => { void navigator.clipboard.writeText(`${text} ${url}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1_800); }).catch(() => undefined); }}><Copy aria-hidden="true" />{copied ? "Copied" : "Copy"}</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(`${text}\n\n${url}`)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a>
          <a href={`mailto:${/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(link.name) ? encodeURIComponent(link.name) : ""}?subject=${encodeURIComponent(`${displayAmount(link.amount)} USDC for you`)}&body=${encodeURIComponent(`${text}\n\n${url}`)}`}><Mail aria-hidden="true" />Email</a>
          <button type="button" onClick={() => { if (typeof navigator.share === "function") void navigator.share({ text, url }).catch(() => undefined); else window.open(`mailto:?subject=${encodeURIComponent("Money for you")}&body=${encodeURIComponent(`${text}\n\n${url}`)}`); }}><Share2 aria-hidden="true" />Share</button>
        </div>
        <p className="card-note">Anyone with this link can take the money, so send it only to {link.name}.</p>
        {backTo && <button type="button" className="text-link" disabled={busy} onClick={() => { void takeBack(); }}><Undo2 aria-hidden="true" />{busy ? "Taking it back…" : "Take it back"}</button>}
      </>}
      {done && <a className="text-link" href={explorerTx(done)} target="_blank" rel="noreferrer">See the proof</a>}
      {problem && <p className="card-bad" role="alert">{problem}</p>}
    </div>
  );
}

/** Every link this device made that still holds money. */
export function OpenLinks({ backTo, onBack }: { readonly backTo: string | null; readonly onBack?: (amount: string) => void }) {
  const [links, setLinks] = useState<readonly ClaimLink[]>([]);
  useEffect(() => {
    let active = true;
    const load = () => {
      void (async () => {
        const open: ClaimLink[] = [];
        for (const link of readLinks().slice(0, 40)) {
          const held = await readUsdc(link.address).catch(() => "1");
          if (Number(held ?? 0) > 0) open.push(link);
          // An empty link older than a day is finished, so it is tidied away.
          else if (Date.now() - Date.parse(link.createdAt) > 86_400_000) forgetLink(link.address);
        }
        if (active) setLinks(open);
      })().catch(() => undefined);
    };
    load();
    window.addEventListener("telya:payment-changed", load);
    window.addEventListener("telya:links-changed", load);
    return () => { active = false; window.removeEventListener("telya:links-changed", load); window.removeEventListener("telya:payment-changed", load); };
  }, []);
  if (links.length === 0) return null;
  return <section className="open-links" aria-label="Payment links"><h2>Your links</h2><div>{links.map((link) => <LinkCard key={link.address} link={link} backTo={backTo} onBack={() => onBack?.(link.amount)} />)}</div></section>;
}

export function Suggestions({ lines, onSay }: { readonly lines: readonly string[]; readonly onSay: (text: string) => void }) {
  return <div className="suggest">{lines.map((line) => <button key={line} type="button" onClick={() => onSay(line)}>{/add/i.test(line) ? <UserPlus aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}{line}</button>)}</div>;
}

/** Someone who signed up to claim a link is taken back to their money. */
export function PendingClaim() {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => { try { setWaiting(window.sessionStorage.getItem("telya.claim") !== null); } catch { /* nothing to claim */ } }, []);
  return waiting ? <div className="waiting-strip got" role="status"><span><strong>Your money is waiting.</strong> Finish claiming it.</span><a href="/claim">Claim</a></div> : null;
}

/** Ask to be paid: a link and a QR code that hold only public details. */
export function RequestCard({ to, amount, people }: { readonly to: string; readonly amount: string | null; readonly people: number }) {
  const [value, setValue] = useState(amount ?? "");
  const [heads, setHeads] = useState(people);
  const [made, setMade] = useState<{ url: string; image: string; each: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState("");
  const ready = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(value) && Number(value) > 0 && Number(shareOf(value, heads)) > 0;
  async function make() {
    try {
      const each = shareOf(value, heads);
      const url = window.location.origin + payRequestPath({ to, amount: each, on: "stellar" });
      setMade({ url, image: await toDataURL(url, { margin: 1, width: 360 }), each });
    } catch { setProblem("The code couldn’t be drawn. Please try again."); }
  }
  if (made) return (
    <div className="chat-card request-card"><header><UsdcLogo /><strong>{displayAmount(made.each)} USDC{heads > 1 ? " each" : ""}</strong></header>
      <img src={made.image} alt="QR code for this payment request" width={180} height={180} />
      <div className="link-do"><button type="button" onClick={() => { void navigator.clipboard.writeText(made.url).then(() => setCopied(true)).catch(() => undefined); }}><Copy aria-hidden="true" />{copied ? "Copied" : "Copy"}</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(`Please pay me ${made.each} USDC with Telya: ${made.url}`)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a>
        <a href={`mailto:?subject=${encodeURIComponent("Payment request")}&body=${encodeURIComponent(`Please pay me ${made.each} USDC with Telya: ${made.url}`)}`}><Mail aria-hidden="true" />Email</a></div>
      <p className="card-note">{heads > 1 ? `Send it to each person. Your own share is the rest of ${value}. ` : ""}They approve it themselves. The same code can be paid more than once.</p></div>
  );
  return (
    <form className="chat-card" onSubmit={(event) => { event.preventDefault(); if (ready) void make(); }}>
      <header><UsdcLogo /><strong>{heads > 1 ? "Split the bill" : "Ask to be paid"}</strong></header>
      <label className="big-amount small"><UsdcLogo /><input inputMode="decimal" placeholder="0" aria-label="Amount in USDC" value={value} onChange={(event) => setValue(event.target.value.replace(/[^\d.]/g, "").slice(0, 12))} /><span>USDC</span></label>
      <div className="chips" role="group" aria-label="Split between, counting you">{[...new Set([1, 2, 3, 4, people])].map((count) => <button key={count} type="button" aria-pressed={heads === count} onClick={() => setHeads(count)}>{count === 1 ? "Just me" : `${count} people`}</button>)}</div>
      {heads > 1 && ready && <p className="card-note">{shareOf(value, heads)} USDC each, counting you.</p>}
      <button className="button wide" disabled={!ready}>Make the request</button>{problem && <p className="card-bad" role="alert">{problem}</p>}
    </form>
  );
}
