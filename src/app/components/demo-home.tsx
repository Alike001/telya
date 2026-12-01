"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import { Keypair } from "@stellar/stellar-sdk";

import { createLink, findLink, type ClaimLink } from "../../demo/claim-link";
import { openThrowaway, readUsdc, refillThrowaway, sendFromThrowaway } from "../../demo/throwaway";
import { answerDemo, type DemoReply } from "../../demo/demo-talk";
import { displayAmount } from "../../domain/pending-payment";
import { changeDemo, demo, findUsername, recordGot, recordSent, restartDemo, savePerson, useDemo, type Demo, type DemoSent } from "../../demo/demo-store";
import { finishCard } from "../../domain/pay-request";
import { usePreferences } from "./preferences";
import { DemoInOut, DemoReceipt, DemoSteps, DemoWelcome } from "./demo-panels";
import { tone } from "../../domain/received";
import { AmountCard, LinkCard, MissingCard, OpenLinks, PersonCard, RequestCard, Suggestions, type ChatCard } from "./chat-cards";
import { goToSignIn, takeDraft, takeReview } from "../sign-in";
import { Delivered } from "./delivered";
import { BaseLogo, StellarLogo, UsdcLogo } from "./token-logos";
import { VoiceComposer } from "./voice-composer";

type Pay = { readonly to: string; readonly address: string; readonly amount: string; readonly hash?: string };
type Line = { readonly id: string; readonly mine: boolean; readonly text: string; readonly card?: ChatCard; readonly pay?: Pay; readonly lines?: readonly string[]; readonly link?: DemoReply["link"] };

/** Look around with a real wallet: no sign-in, real Testnet payments, nothing to lose. */
export function DemoHome() {
  const store = useDemo();
  const [balance, setBalance] = useState<string | null>(null);
  const [kola, setKola] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [lines, setLines] = useState<readonly Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [refilling, setRefilling] = useState(false);
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<DemoSent | null>(null);
  const [preferences, changePreferences] = usePreferences();
  const stream = useRef<HTMLDivElement>(null);
  const working = useRef(false);

  const refresh = async (current: Demo) => {
    const [mine, his] = await Promise.all([readUsdc(Keypair.fromSecret(current.you).publicKey()), readUsdc(Keypair.fromSecret(current.kola).publicKey())]);
    setBalance(mine);
    setKola(his);
  };

  const open = async () => {
    setProblem("");
    const current = demo();
    try {
      const you = Keypair.fromSecret(current.you);
      const before = await readUsdc(you.publicKey());
      // Nobody should arrive to an empty demo, so a nearly spent one is refilled.
      const empty = before === null || Number(before) < 1;
      await Promise.all([openThrowaway(you, null), openThrowaway(Keypair.fromSecret(current.kola), null)]);
      if (empty) recordGot(await refillThrowaway(you, "20"));
      await refresh(current);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The demo wallet couldn’t open. Please try again.");
    }
  };
  async function refill() {
    if (!store || refilling || working.current) return;
    working.current = true;
    setRefilling(true);
    setNote("");
    try {
      const added = await refillThrowaway(Keypair.fromSecret(store.you), "20");
      if (added !== "0") recordGot(added);
      await refresh(demo());
    } catch (error) {
      setNote(error instanceof Error ? error.message : "It couldn’t be refilled just now.");
    } finally {
      working.current = false;
      setRefilling(false);
    }
  }
  function restart() {
    if (working.current || !window.confirm("Start again with a fresh 20 USDC? This clears the demo’s history. Links you made stay.")) return;
    restartDemo();
    setLines([]);
    setBalance(null);
    setKola(null);
    void open();
  }
  const sayRef = useRef<(text: string) => Promise<void>>(async () => undefined);
  useEffect(() => {
    const draft = takeDraft();
    const go = takeReview();
    if (draft && go) changeDemo({ welcomed: true });
    void open().then(() => { if (draft && go) void sayRef.current(draft); });
    if (draft && !go) setTimeout(() => window.dispatchEvent(new CustomEvent("telya:prefill-payment", { detail: draft })), 80);
  }, []);
  const passAt = store?.pass ? `${store.pass.account}.${store.pass.spent}` : "";
  useEffect(() => { if (passAt) void refresh(demo()).catch(() => undefined); }, [passAt]);
  useEffect(() => { if (lines.length) stream.current?.scrollTo({ top: stream.current.scrollHeight, behavior: "smooth" }); }, [lines, busy]);

  const add = (line: Omit<Line, "id">) => setLines((before) => [...before, { ...line, id: crypto.randomUUID() }]);
  const me = store ? Keypair.fromSecret(store.you).publicKey() : null;

  async function say(typed: string) {
    const text = finishCard(typed, lines[lines.length - 1]?.card) ?? typed;
    if (working.current) {
      // Never lose what someone typed: put it back and say why.
      add({ mine: false, text: "One moment, I’m still finishing the last thing. Your message is back in the box." });
      setTimeout(() => window.dispatchEvent(new CustomEvent("telya:prefill-payment", { detail: text })), 60);
      return;
    }
    working.current = true;
    add({ mine: true, text });
    setBusy(true);
    try {
      const reply = answerDemo(text, { balance, kola, sent: store?.sent ?? [] });
      if (reply.pay) {
        const { to, amount } = reply.pay;
        const name = to.replace(/^@/, "").toLowerCase();
        const address = /^[GC][A-Z2-7]{55}$/.test(to) ? to : name === "kola" && store ? Keypair.fromSecret(store.kola).publicKey() : await findUsername(name);
        if (!address) add({ mine: false, text: "", card: { kind: "missing", to: `@${name}`, amount } });
        else if (balance !== null && Number(amount) > Number(balance)) add({ mine: false, text: `You have ${displayAmount(balance)} USDC here, so that isn’t enough. Nothing moved.`, card: { kind: "amount", to } });
        else add({ mine: false, text: "Here it is. Nothing moves until you approve.", pay: { to, address, amount } });
      } else if (reply.save) {
        const saved = await savePerson(reply.save).catch((error: unknown) => error instanceof Error ? error : new Error("I couldn’t save that person just now."));
        if (typeof saved === "string") add({ mine: false, text: saved, card: { kind: "amount", to: `@${reply.save}` } });
        else add({ mine: false, text: saved.message, ...(/can be paid yet/.test(saved.message) ? { card: { kind: "missing" as const, to: `@${reply.save}`, amount: null } } : {}) });
      } else if (reply.request && me) add({ mine: false, text: "", card: { kind: "request", to: me, ...reply.request } });
      else if (reply.open) {
        const turns = [...lines.filter((line) => line.text).map((line) => ({ role: line.mine ? "user" : "assistant", content: line.text })), { role: "user", content: text }].slice(-6);
        const answer = await fetch("/api/demo-chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ turns }) })
          .then(async (response) => response.ok ? (await response.json() as { text?: unknown }).text : null).catch(() => null);
        if (typeof answer === "string" && answer) add({ mine: false, text: answer });
        else add({ mine: false, text: reply.text, ...(reply.lines ? { lines: reply.lines } : {}) });
      } else add({ mine: false, text: reply.text, ...(reply.card ? { card: reply.card } : {}), ...(reply.lines ? { lines: reply.lines } : {}), ...(reply.link ? { link: reply.link } : {}) });
    } catch (error) {
      add({ mine: false, text: error instanceof Error ? error.message : "I couldn’t do that just now. Nothing moved." });
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  sayRef.current = say;

  async function approve(line: Line) {
    if (!line.pay || !store || working.current) return;
    working.current = true;
    setPaying(line.id);
    try {
      const sent = await sendFromThrowaway(Keypair.fromSecret(store.you), line.pay.address, line.pay.amount);
      recordSent({ hash: sent.hash, to: line.pay.to, amount: sent.amount });
      if (findLink(line.pay.address)) changeDemo({ linked: true });
      const next = demo();
      setLines((before) => before.map((item) => item.id === line.id ? { ...item, text: "", pay: { ...line.pay!, hash: sent.hash } } : item));
      working.current = false;
      void refresh(next).catch(() => undefined);
      if (findLink(line.pay.address)) add({ mine: false, text: "", card: { kind: "link", address: line.pay.address } });
    } catch (error) {
      add({ mine: false, text: error instanceof Error ? error.message : "Stellar didn’t accept that. Nothing moved." });
    } finally {
      working.current = false;
      setPaying(null);
    }
  }

  async function byLink(name: string, amount: string) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try {
      const link: ClaimLink = await createLink({ amount, name, from: "" });
      add({ mine: false, text: "The link is ready. Approve, and the money waits inside it for them.", pay: { to: `${name}, by link`, address: link.address, amount } });
    } catch (error) {
      add({ mine: false, text: error instanceof Error ? error.message : "The link couldn’t be made. Nothing moved." });
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  const started = lines.length > 0;
  return (
    <div className={`talk member demo-talk ${started ? "started" : ""}`}>
      {started && <div className="talk-bar"><p className="demo-balance"><UsdcLogo />{balance === null ? "…" : displayAmount(balance)} <span>demo wallet</span></p>
        <button type="button" className="chats-button" onClick={() => setLines([])}>New</button></div>}
      <DemoWelcome onStart={() => { void say("Send 1 USDC to @kola"); }} />
      <div className="conversation-stream" role="log" aria-label="Conversation" ref={stream}>
        {!started && <div className="welcome">
          <p className="demo-flag"><b>Demo wallet</b><span>Real Stellar testnet payments. No sign-in, nothing to lose.</span><button type="button" onClick={() => goToSignIn()}>Make it mine</button></p>
          <div className="home-grid">
            <section className="wallet" aria-label="Demo balance">
              <p>Hi there, you have<button type="button" className="wallet-eye" aria-pressed={preferences.hideBalances} aria-label={preferences.hideBalances ? "Show my balance" : "Hide my balance"} onClick={() => changePreferences({ hideBalances: !preferences.hideBalances })}>{preferences.hideBalances ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></p>
              <strong className="tabular">{balance !== null ? preferences.hideBalances ? "* * * *" : `${displayAmount(balance)} USDC` : problem ? "Not open yet" : "Opening…"}</strong>
              <dl><div><dt><StellarLogo />Stellar</dt><dd>{balance !== null ? preferences.hideBalances ? "* * * *" : `${displayAmount(balance)} USDC` : problem ? problem : "Opening a real testnet account"}</dd></div><div><dt><BaseLogo />Base</dt><dd><button type="button" className="wallet-link" onClick={() => goToSignIn()}>Link with an account</button></dd></div></dl>
              <div className="wallet-do">
                {problem ? <button type="button" onClick={() => { void open(); }}><RefreshCw aria-hidden="true" />Try again</button> : <>
                  <button type="button" disabled={balance === null} onClick={() => add({ mine: false, text: "Who are you paying?", card: { kind: "person", amount: "?" } })}>Send</button>
                  <button type="button" disabled={balance === null || refilling || Number(balance) >= 20} onClick={() => { void refill(); }}>{refilling ? "Adding…" : "Refill to 20"}</button>
                  <button type="button" disabled={balance === null} onClick={() => { void say("Send a link to a friend"); }}>Pay by link</button>
                  <button type="button" onClick={() => { void say("Request money"); }}>Request</button>
                  <a href="/connect">AI apps</a></>}
              </div>
              <small>{note || <>Only this browser has this wallet. <button type="button" className="wallet-link" onClick={restart}>Start again</button></>}</small>
            </section>
            <section className="home-people" aria-label="Pay someone">
              <header><h2>Who are you paying?</h2><a href="#contacts">People</a></header>
              <div><button type="button" disabled={balance === null} onClick={() => { void say("Send 5 USDC to @kola"); }}><span className="avatar" data-tone={tone("@kola")} aria-hidden="true">K</span>kola</button>
                {(store?.people ?? []).slice(0, 3).map((person) => <button key={person.name} type="button" disabled={balance === null} onClick={() => { void say(`Send USDC to @${person.name}`); }}><span className="avatar" data-tone={tone(`@${person.name}`)} aria-hidden="true">{person.name.slice(0, 1).toUpperCase()}</span>{person.name}</button>)}
                <button type="button" disabled={balance === null} onClick={() => window.dispatchEvent(new CustomEvent("telya:prefill-payment", { detail: "Send 1 USDC to @" }))}><span className="avatar new" aria-hidden="true">@</span>Anyone</button></div>
              <p className="demo-kola">{kola === null ? "Kola is a demo friend with his own Stellar account." : Number(kola) > 0 ? `Kola has ${displayAmount(kola)} USDC. “Ah! It don land.”` : "Kola is a demo friend. He has 0 USDC and big hopes."}</p>
            </section>
            <DemoInOut hidden={preferences.hideBalances} />
            <section className="home-feed"><header><h2>{store?.sent.length ? "Lately" : "Try it. It really works."}</h2>{store?.sent.length ? <a href="#activity">See all</a> : null}</header>
              {store?.sent.length ? <ul>{store.sent.slice(0, 3).map((item) => <li key={item.hash}><button type="button" onClick={() => setReceipt(item)}><span className="avatar" data-tone={tone(item.to)} aria-hidden="true">{item.to.replace(/^@/, "").slice(0, 1).toUpperCase()}</span><span><strong>{item.to.length > 22 ? `${item.to.slice(0, 6)}…${item.to.slice(-4)}` : item.to}</strong><small>{item.agent ? "By your agent. " : ""}Delivered</small></span><b className="tabular">{preferences.hideBalances ? "* * * *" : `−${displayAmount(item.amount)}`}</b></button></li>)}</ul>
                : <Suggestions lines={["Send 5 USDC to @kola", "Send 2 USDC to ada@example.com", "Split 30 between 3", "Abeg send 1 USDC give @kola", "What can you do?"]} onSay={(text) => { void say(text); }} />}
            </section>
            <DemoSteps onSay={(text) => { void say(text); }} />
            <OpenLinks backTo={me} onBack={(amount) => { recordGot(amount); void refresh(demo()).catch(() => undefined); }} />
          </div>
        </div>}
        {lines.map((line) => (
          <div key={line.id} className={`stream-item ${line.mine ? "user" : "telya"} ${line.card || line.pay ? "has-card" : ""}`}>
            {line.text && <div className="stream-bubble"><p className="bubble-text">{line.text}</p></div>}
            {line.card?.kind === "amount" && <AmountCard to={line.card.to} balances={{ stellar: balance, base: null }} disabled={busy} onSay={(text) => { void say(text); }} />}
            {line.card?.kind === "person" && <PersonCard amount={line.card.amount} people={["kola", ...(store?.people ?? []).map((person) => person.name)]} disabled={busy} onSay={(text) => { void say(text); }} />}
            {line.card?.kind === "missing" && <MissingCard to={line.card.to} amount={line.card.amount} busy={busy} onLink={(amount) => { void byLink(line.card!.kind === "missing" ? line.card!.to : "a friend", amount); }} onOther={() => window.dispatchEvent(new CustomEvent("telya:prefill-payment", { detail: `Send ${line.card?.kind === "missing" ? line.card.amount ?? "1" : "1"} USDC to @` }))} />}
            {line.card?.kind === "request" && <RequestCard to={line.card.to} amount={line.card.amount} people={line.card.people} />}
            {line.card?.kind === "link" && findLink(line.card.address) && <LinkCard link={findLink(line.card.address)!} backTo={me} onBack={() => { if (line.card?.kind === "link") recordGot(findLink(line.card.address)?.amount ?? "0"); if (store) void refresh(store); }} />}
            {line.pay && (
              <div className="chat-card pay-card">
                {line.pay.hash ? <><p className="pay-amount tabular"><UsdcLogo />{line.pay.amount} USDC</p><Delivered name={line.pay.to} /><strong className="pay-done">Delivered to {line.pay.to.length > 24 ? `${line.pay.to.slice(0, 6)}…${line.pay.to.slice(-4)}` : line.pay.to}</strong>
                  <button type="button" className="button wide" onClick={() => setReceipt(demo().sent.find((item) => item.hash === line.pay!.hash) ?? { hash: line.pay!.hash!, to: line.pay!.to, amount: line.pay!.amount })}>View receipt</button></> : <>
                  <p className="pay-amount tabular"><UsdcLogo />{line.pay.amount} USDC</p><p className="pay-to">to <strong>{line.pay.to.length > 24 ? `${line.pay.to.slice(0, 6)}…${line.pay.to.slice(-4)}` : line.pay.to}</strong></p>
                  <dl className="pay-facts"><div><dt>Network</dt><dd><StellarLogo />Stellar</dd></div><div><dt>Address</dt><dd>{line.pay.address.slice(0, 6)}…{line.pay.address.slice(-6)}</dd></div><div><dt>Takes</dt><dd>Seconds</dd></div></dl>
                  <button type="button" className="button wide" disabled={paying !== null} onClick={() => { void approve(line); }}>{paying === line.id ? <><Loader2 className="spinner" aria-hidden="true" />Sending on Stellar…</> : "Approve"}</button></>}
              </div>)}
            {line.lines && <Suggestions lines={line.lines} onSay={(text) => { void say(text); }} />}
            {line.link && (line.link.href === "/signin" ? <button type="button" className="button" onClick={() => goToSignIn()}>{line.link.label}</button> : <a className="text-link" href={line.link.href}>{line.link.label}</a>)}
          </div>
        ))}
        {busy && <div className="stream-item telya" role="status"><div className="stream-bubble thinking"><span /><span /><span /><em>Checking</em></div></div>}
      </div>
      {receipt && <DemoReceipt item={receipt} onClose={() => setReceipt(null)} />}
      <div className="docked-composer-area">
        <VoiceComposer onSend={(text) => { void say(text); }} onTalk={() => add({ mine: false, text: "Voice comes with your own account, because it needs your microphone and your people. Everything else works here: type what you would say.", link: { label: "Create my account", href: "/signin" } })} isProcessing={busy} />
        <p className="composer-note">Nothing moves until you approve it.</p>
      </div>
    </div>
  );
}
