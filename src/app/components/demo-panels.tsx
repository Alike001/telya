"use client";

import { useState } from "react";
import { Bot, Loader2, UserPlus } from "lucide-react";
import { Keypair } from "@stellar/stellar-sdk";

import { openDemoPass, payFromDemoPass } from "../../demo/demo-pass";
import { changeDemo, demo, recordSent, savePerson, useDemo } from "../../demo/demo-store";
import { explorerTx } from "../../demo/throwaway";
import { displayAmount } from "../../domain/pending-payment";
import { tone } from "../../domain/received";
import { AgentRefusedError } from "../../stellar/agent-sign";
import { goToSignIn } from "../sign-in";
import { prefillPayment } from "./prefill-payment";
import { StellarLogo, UsdcLogo } from "./token-logos";

const short = (to: string) => to.length > 24 ? `${to.slice(0, 6)}…${to.slice(-4)}` : to;
const say = (error: unknown) => error instanceof Error ? error.message : "That didn’t work. Please try again.";
const Flag = () => <p className="demo-flag"><b>Demo wallet</b><span>Real Stellar testnet. Lives in this browser only.</span><button type="button" onClick={() => goToSignIn()}>Make it mine</button></p>;

export function DemoActivity() {
  const store = useDemo();
  return (
    <div className="demo-panel"><Flag /><h1>Activity</h1>
      {!store?.sent.length ? <><p>Nothing yet. Pay Kola 1 USDC and it appears here with its proof.</p><button type="button" className="button" onClick={() => prefillPayment("Send 1 USDC to @kola")}>Pay Kola</button></>
        : <ul className="demo-list">{store.sent.map((item) => <li key={item.hash}><a href={explorerTx(item.hash)} target="_blank" rel="noreferrer">
          <span className="avatar" data-tone={tone(item.to)} aria-hidden="true">{item.to.replace(/^@/, "").slice(0, 1).toUpperCase()}</span>
          <span><strong>{short(item.to)}</strong><small><StellarLogo />{item.agent ? "Paid by your agent. " : "Delivered. "}Open the proof</small></span><b className="tabular">−{displayAmount(item.amount)}</b></a></li>)}</ul>}
    </div>
  );
}

export function DemoPeople() {
  const store = useDemo();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const people = [{ name: "kola" }, ...(store?.people ?? [])];
  return (
    <div className="demo-panel"><Flag /><h1>People</h1>
      <form className="demo-add" onSubmit={(event) => {
        event.preventDefault();
        setBusy(true); setNote(null);
        void savePerson(name).then((text) => { setNote({ text, bad: false }); setName(""); }).catch((error: unknown) => setNote({ text: say(error), bad: true })).finally(() => setBusy(false));
      }}>
        <input className="card-input" value={name} placeholder="@username" aria-label="Username to add" onChange={(event) => setName(event.target.value)} />
        <button className="button" disabled={busy || !name.trim()}><UserPlus aria-hidden="true" />{busy ? "Checking…" : "Add"}</button>
      </form>
      {note && <p className={note.bad ? "card-bad" : "card-note"} role="status">{note.text}</p>}
      <ul className="demo-list">{people.map((person) => <li key={person.name}><button type="button" onClick={() => prefillPayment(`Send 1 USDC to @${person.name}`)}>
        <span className="avatar" data-tone={tone(`@${person.name}`)} aria-hidden="true">{person.name.slice(0, 1).toUpperCase()}</span>
        <span><strong>@{person.name}</strong><small>{person.name === "kola" ? "Your demo friend" : "On Telya"}</small></span><b>Pay</b></button></li>)}</ul>
      <p>Someone has no username? Say “Send 1 USDC to ada@example.com” on Home and Telya makes them a link.</p>
    </div>
  );
}

/** A real smart account with a real limit, so a visitor can watch Stellar refuse an agent. */
export function DemoPassPanel() {
  const store = useDemo();
  const pass = store?.pass ?? null;
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [results, setResults] = useState<readonly { amount: string; ok: boolean; text: string; hash?: string }[]>([]);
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
      setResults((before) => [{ amount, ok: true, text: "The agent paid Kola by itself.", hash }, ...before]);
    } catch (error) {
      // Only a refusal that came from the contracts is reported as one.
      if (error instanceof AgentRefusedError && /Error\((?:Auth|Contract)/.test(error.message)) setResults((before) => [{ amount, ok: false, text: "Stellar refused. Nothing moved." }, ...before]);
      else setProblem(say(error));
    } finally { setBusy(""); }
  }
  return (
    <div className="demo-panel"><Flag /><h1>Agent Pass</h1><p>Give an agent an allowance, not your wallet. Then try to break it.</p>
      {!pass ? <div className="chat-card"><header><Bot aria-hidden="true" /><strong>A 1 USDC pass for one day</strong></header>
        <p>This opens a real smart account on Stellar, puts 2 USDC in it, and lets an agent key spend only 1.</p>
        <button type="button" className="button wide" disabled={busy !== ""} onClick={() => { void make(); }}>{busy ? <><Loader2 className="spinner" aria-hidden="true" />{busy}…</> : "Create the pass"}</button></div>
        : <div className="chat-card"><header><UsdcLogo /><strong>{left} of {pass.limit} USDC left</strong></header>
          <p>The smart account had 2 USDC to start. The agent may spend 1. Tell it to pay Kola:</p>
          <div className="chips">{["0.2", "0.5", "1.5"].map((amount) => <button key={amount} type="button" disabled={busy !== ""} onClick={() => { void spend(amount); }}>{busy === amount ? "Asking Stellar…" : `Pay ${amount}`}</button>)}</div>
          {results.map((result, index) => <p key={results.length - index} className={result.ok ? "link-state" : "link-state open"} role="status">{result.amount} USDC: {result.text}{result.hash && <>{" "}<a href={explorerTx(result.hash)} target="_blank" rel="noreferrer">Proof</a></>}</p>)}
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
  return <section className="demo-steps" aria-label="Try these"><h2>Try these {steps.filter((step) => step.done).length}/{steps.length}</h2><ol>{steps.map((step) => <li key={step.label}><button type="button" data-done={step.done} onClick={step.go}><i aria-hidden="true">{step.done ? "✓" : ""}</i>{step.label}{step.done && <span className="sr-only"> done</span>}</button></li>)}</ol></section>;
}
