"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Bot, Loader2, Search, Send, Trash2, UserPlus } from "lucide-react";
import { Keypair } from "@stellar/stellar-sdk";

import { openDemoPass, payFromDemoPass } from "../../demo/demo-pass";
import { changeDemo, demo, recordSent, savePerson, useDemo, type DemoSent } from "../../demo/demo-store";
import { explorerTx } from "../../demo/throwaway";
import { addAmounts, displayAmount } from "../../domain/pending-payment";
import { tone } from "../../domain/received";
import { AgentRefusedError } from "../../stellar/agent-sign";
import { goToSignIn } from "../sign-in";
import { usePreferences } from "./preferences";
import { SimpleReceipt } from "./simple-receipt";
import { prefillPayment } from "./prefill-payment";
import { StellarLogo, UsdcLogo } from "./token-logos";

const short = (to: string) => to.length > 24 ? `${to.slice(0, 6)}…${to.slice(-4)}` : to;
const say = (error: unknown) => error instanceof Error ? error.message : "That didn’t work. Please try again.";
export const ConnectStrip = () => <a className="connect-strip" href="/connect"><Bot aria-hidden="true" /><span><strong>Use Telya in Claude, ChatGPT or Cursor</strong><small>One click, no key. You approve every payment.</small></span><ArrowUpRight aria-hidden="true" /></a>;
const Flag = () => <p className="demo-flag"><b>Demo wallet</b><span>Real Stellar testnet. Lives in this browser only.</span><button type="button" onClick={() => goToSignIn()}>Make it mine</button></p>;

export function DemoReceipt({ item, onClose }: { readonly item: DemoSent; readonly onClose: () => void }) {
  return <SimpleReceipt onClose={onClose} view={{
    amount: displayAmount(item.amount), who: `to ${short(item.to)}`, headline: "Delivered", at: item.at ?? null, hash: item.hash, proofUrl: explorerTx(item.hash),
    rows: [["To", short(item.to)], ["How", "Direct on Stellar"], ["Paid by", item.agent ? "Your demo agent" : "Your demo wallet"]],
    steps: [item.agent ? "Your agent asked, inside its limit" : "You approved it", "Sent on Stellar", "Permanent on Stellar"],
  }} />;
}

export function DemoInOut({ hidden }: { readonly hidden: boolean }) {
  const store = useDemo();
  const [days, setDays] = useState(7);
  const recent = (at?: string) => !at || Date.now() - Date.parse(at) < days * 86_400_000;
  const show = (amounts: readonly string[]) => hidden ? "* * * *" : addAmounts(amounts);
  return (
    <section className="in-out" aria-label="Money in and out">
      <div className="in-out-pick" role="group" aria-label="Period">{[7, 30].map((item) => <button key={item} type="button" aria-pressed={days === item} onClick={() => setDays(item)}>{item} days</button>)}</div>
      <p className="in"><ArrowDownLeft aria-hidden="true" /><span>In</span><strong className="tabular">{show((store?.got ?? []).filter((item) => recent(item.at)).map((item) => item.amount))}</strong></p>
      <p className="out"><ArrowUpRight aria-hidden="true" /><span>Out</span><strong className="tabular">{show((store?.sent ?? []).filter((item) => recent(item.at)).map((item) => item.amount))}</strong></p>
    </section>
  );
}

export function DemoActivity() {
  const store = useDemo();
  const [preferences] = usePreferences();
  const [filter, setFilter] = useState<"all" | "in" | "out" | "agent">("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<DemoSent | null>(null);
  const query = search.trim().toLowerCase();
  const sent = (store?.sent ?? []).filter((item) => (filter !== "agent" || item.agent) && (!query || item.to.toLowerCase().includes(query) || item.amount.includes(query)));
  const got = store?.got ?? [];
  const when = (at?: string) => at ? new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Earlier";
  return (
    <div className="demo-panel"><Flag /><h2>Activity</h2><DemoInOut hidden={preferences.hideBalances} />
      <div className="direction" role="group" aria-label="Show">{(["all", "in", "out", "agent"] as const).map((item) => <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>{{ all: "Everything", in: "Money in", out: "Money out", agent: "By agent" }[item]}</button>)}</div>
      {(filter === "all" || filter === "in") && got.length > 0 && <section className="received"><h3>Added</h3><ul>{got.slice(0, 5).map((item) => <li key={item.at}><span className="avatar" aria-hidden="true">+</span><span><strong>Demo dollars</strong><small>{when(item.at)}</small></span><b className="tabular">{preferences.hideBalances ? "* * * *" : `+${displayAmount(item.amount)} USDC`}</b></li>)}</ul></section>}
      {filter === "in" && got.length === 0 && <p className="received-none">Nothing has come in yet.</p>}
      {filter !== "in" && <><div className="search-bar-box"><Search className="search-icon" aria-hidden="true" /><input className="activity-search-input" placeholder="Search a name or amount" aria-label="Search" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        {sent.length === 0 ? <div className="demo-none"><p>{store?.sent.length ? "Nothing matches that." : "Nothing yet. Pay Kola 1 USDC and it appears here."}</p>{!store?.sent.length && <button type="button" className="button" onClick={() => prefillPayment("Send 1 USDC to @kola")}>Pay Kola</button>}</div>
          : <ul className="demo-list">{sent.map((item) => <li key={item.hash}><button type="button" onClick={() => setOpen(item)}>
            <span className="avatar" data-tone={tone(item.to)} aria-hidden="true">{item.agent ? <Bot /> : item.to.replace(/^@/, "").slice(0, 1).toUpperCase()}</span>
            <span><strong>{short(item.to)}</strong><small><StellarLogo />{item.agent ? "By agent, " : ""}{when(item.at)}</small></span><span className="demo-sum"><b className="tabular">{preferences.hideBalances ? "* * * *" : `${displayAmount(item.amount)} USDC`}</b><small>Delivered</small></span></button></li>)}</ul>}</>}
      {open && <DemoReceipt item={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function DemoPeople() {
  const store = useDemo();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 7_000);
    return () => clearTimeout(timer);
  }, [note]);
  const people = [{ name: "kola" }, ...(store?.people ?? [])].filter((person) => person.name.includes(search.trim().replace(/^@/, "").toLowerCase()));
  return (
    <div className="demo-panel"><Flag /><h2>People</h2><p>Pay any Telya username. Saving them here is optional.</p>
      <form className="demo-add" onSubmit={(event) => {
        event.preventDefault();
        setBusy(true); setNote(null);
        void savePerson(name).then((text) => { setNote({ text, bad: false }); setName(""); }).catch((error: unknown) => { setNote({ text: say(error), bad: true }); setName(""); }).finally(() => setBusy(false));
      }}>
        <input className="card-input" value={name} placeholder="@username" aria-label="Username to add" onChange={(event) => setName(event.target.value)} />
        <button className="button" disabled={busy || !name.trim()}><UserPlus aria-hidden="true" />{busy ? "Checking…" : "Add person"}</button>
      </form>
      {note && <div className={note.bad ? "demo-note bad" : "demo-note"} role="status"><span>{note.text}</span>{note.bad && /by link/.test(note.text) && <button type="button" className="text-link" onClick={() => prefillPayment("Send a link to a friend")}>Pay by link</button>}</div>}
      <div className="contacts-search-box"><Search className="search-icon" aria-hidden="true" /><input className="search-input" placeholder="Search" aria-label="Search people" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
      <div className="contacts-list">{people.map((person) => <div className="contact-card" key={person.name}>
        <div className="contact-card-left"><div className="contact-avatar">{person.name.slice(0, 2).toUpperCase()}</div><div className="contact-info"><div className="contact-name-row"><strong>{person.name}</strong><span className="contact-handle">{person.name === "kola" ? "Your demo friend" : `@${person.name}`}</span></div>
          <div className="contact-network-row"><span className="pref-network-tag stellar">{person.name === "kola" ? "Demo on Stellar" : "Verified Stellar"}</span></div></div></div>
        <div className="contact-card-actions"><button type="button" className="pay-contact-btn" onClick={() => prefillPayment(`Send 1 USDC to @${person.name}`)}><Send className="btn-icon-sm" aria-hidden="true" /><span>Pay on Stellar</span></button>
          {person.name !== "kola" && <button type="button" className="delete-contact-btn" aria-label={`Remove @${person.name}`} onClick={() => changeDemo({ people: demo().people.filter((item) => item.name !== person.name) })}><Trash2 className="trash-icon" aria-hidden="true" /></button>}</div></div>)}</div>
    </div>
  );
}

/** A real smart account with a real limit, so a visitor can watch Stellar refuse an agent. */
export function DemoPassPanel() {
  const store = useDemo();
  const pass = store?.pass ?? null;
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [results, setResults] = useState<readonly { amount: string; ok: boolean; text: string; hash?: string; at?: string }[]>([]);
  const [receipt, setReceipt] = useState<DemoSent | null>(null);
  const left = pass ? Math.round((Number(pass.limit) - Number(pass.spent)) * 1e6) / 1e6 : 0;
  async function make() {
    setProblem("");
    setBusy("Getting your demo wallet ready");
    try {
      const payer = Keypair.fromSecret(demo().you);
      changeDemo({ pass: await openDemoPass(payer, "1", "2", setBusy) });
    } catch (error) { setProblem(say(error)); } finally { setBusy(""); }
  }
  async function spend(amount: string) {
    const current = demo();
    if (!current.pass) return;
    setBusy(amount); setProblem("");
    try {
      const hash = await payFromDemoPass(Keypair.fromSecret(current.you), current.pass, Keypair.fromSecret(current.kola).publicKey(), amount);
      recordSent({ hash, to: "@kola", amount, agent: true });
      changeDemo({ pass: { ...current.pass, spent: String(Math.round((Number(current.pass.spent) + Number(amount)) * 1e6) / 1e6) } });
      setResults((before) => [{ amount, ok: true, text: "The agent paid Kola by itself.", hash, at: new Date().toISOString() }, ...before]);
    } catch (error) {
      // Only a refusal that came from the contracts is reported as one.
      if (error instanceof AgentRefusedError && /Error\((?:Auth|Contract)/.test(error.message)) setResults((before) => [{ amount, ok: false, text: "Stellar refused. Nothing moved." }, ...before]);
      else setProblem(say(error));
    } finally { setBusy(""); }
  }
  return (
    <div className="demo-panel"><Flag /><h2>Agent Pass</h2><p>Give an agent an allowance, not your wallet. Then try to break it.</p><ConnectStrip />
      {!pass ? <div className="chat-card"><header><Bot aria-hidden="true" /><strong>A 1 USDC pass for one day</strong></header>
        <p>This opens a real smart account on Stellar, puts 2 USDC in it, and lets an agent key spend only 1.</p>
        <button type="button" className="button wide" disabled={busy !== ""} onClick={() => { void make(); }}>{busy ? <><Loader2 className="spinner" aria-hidden="true" />{busy}…</> : "Create the pass"}</button></div>
        : <div className="chat-card"><header><UsdcLogo /><strong>{left} of {pass.limit} USDC left</strong></header>
          <p>The smart account had 2 USDC to start. The agent may spend 1. Tell it to pay Kola:</p>
          <div className="chips">{["0.2", "0.5", "1.5"].map((amount) => <button key={amount} type="button" disabled={busy !== ""} onClick={() => { void spend(amount); }}>{busy === amount ? "Asking Stellar…" : `Pay ${amount}`}</button>)}</div>
          {results.map((result, index) => <p key={results.length - index} className={result.ok ? "link-state" : "link-state open"} role="status">{result.amount} USDC: {result.text}{result.hash && <>{" "}<button type="button" className="text-link" onClick={() => setReceipt({ hash: result.hash!, to: "@kola", amount: result.amount, agent: true, at: result.at! })}>Receipt</button></>}</p>)}
          {receipt && <DemoReceipt item={receipt} onClose={() => setReceipt(null)} />}
          <a className="text-link" href={`https://stellar.expert/explorer/testnet/contract/${pass.account}`} target="_blank" rel="noreferrer">See the smart account</a>
          <p className="card-note">The pass ends after about a day. With your own account, your passkey makes the pass and you can connect any AI agent to it over MCP.</p>
          {Number(left) < 0.2 && <button type="button" className="text-link" disabled={busy !== ""} onClick={() => { changeDemo({ pass: null }); setResults([]); }}>Make a new pass</button>}</div>}
      {problem && <p className="card-bad" role="alert">{problem}</p>}
    </div>
  );
}

const STEPS = [
  ["You’re in a real wallet", "Telya sends digital dollars (USDC) on Stellar. This demo wallet holds 20 test dollars. No sign-in, nothing to lose."],
  ["Say it like you’d tell a friend", "Try “Send 5 USDC to @kola”, or an email address. Telya shows you the card. Nothing moves until you approve."],
  ["Then go further", "Pay by link, ask to be paid with a QR code, or give an AI agent a small allowance and watch Stellar stop it at the limit."],
] as const;

/** First visit only: three short steps, then straight to a first payment. */
export function DemoWelcome({ onStart }: { readonly onStart: () => void }) {
  const store = useDemo();
  const [at, setAt] = useState(0);
  if (!store || store.welcomed) return null;
  const close = () => changeDemo({ welcomed: true });
  return (
    <div className="welcome-tour" role="dialog" aria-modal="true" aria-label="Welcome to Telya" onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
      <div className="chat-card">
        <p className="tour-count">{at + 1} of {STEPS.length}</p><h2>{STEPS[at]![0]}</h2><p>{STEPS[at]![1]}</p>
        {at < STEPS.length - 1 ? <button type="button" className="button wide" autoFocus onClick={() => setAt(at + 1)}>Next</button>
          : <button type="button" className="button wide" onClick={() => { close(); onStart(); }}>Send my first payment</button>}
        <button type="button" className="text-link" onClick={close}>Skip</button>
      </div>
    </div>
  );
}

export function DemoSteps({ onSay }: { readonly onSay: (text: string) => void }) {
  const store = useDemo();
  if (!store) return null;
  const steps = [
    { label: "Pay Kola 1 USDC", done: store.sent.some((item) => item.to === "@kola" && !item.agent), go: () => onSay("Send 1 USDC to @kola") },
    { label: "Pay someone by link", done: store.linked, go: () => onSay("Send a link to a friend") },
    { label: "Let an AI agent spend", done: store.pass !== null, go: () => { window.location.hash = "agent-pass"; } },
  ];
  return <section className="try-steps" aria-label="Try these"><h2>Try these {steps.filter((step) => step.done).length}/{steps.length}</h2><ol>{steps.map((step) => <li key={step.label}><button type="button" data-done={step.done} onClick={step.go}><i aria-hidden="true">{step.done ? "✓" : ""}</i>{step.label}{step.done && <span className="sr-only"> done</span>}</button></li>)}</ol></section>;
}
