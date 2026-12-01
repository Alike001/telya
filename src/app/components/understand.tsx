"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";

import { parseNaturalLanguageIntent } from "../../domain/intent-parser";
import { DRAFT_KEY } from "../sign-in";

const TRY = ["Send 25 USDC to @kola", "Pay @ada 12.50 from Base", "Send 5 to @kola and 3 to @ada", "Send -5 USDC to @kola", "Where is my money?"] as const;
const NETWORK = { stellar: "Stellar", base: "Base" } as const;

/** The app's own reader, running here. It shows what Telya understands, and what it refuses to guess. */
export function Understand() {
  const [text, setText] = useState<string>(TRY[0]);
  const read = parseNaturalLanguageIntent(text);
  const payment = read.kind === "payment";
  const asks = read.kind === "clarification";
  const answer = payment ? "Clear. Telya shows you a card, and waits for your touch."
    : asks ? read.clarificationQuestion ?? "Telya asks before it does anything."
    : read.kind === "balance_check" ? "Telya reads your balance from the network, never from memory."
    : read.kind === "activity_check" ? "Telya shows where it is, step by step, with proof."
    : read.kind === "agent_pass_check" ? "Telya shows the allowance, what is spent and when it ends."
    : text.trim() ? "No payment here, so nothing moves. Telya just talks." : "Type anything you would say to a friend.";
  return (
    <section className="understand" aria-label="Try how Telya understands you">
      <div>
        <h2>Say it your way.<br />It never guesses.</h2>
        <p>Type a sentence. This is the same reader the app uses, running on this page. It reads what you said, and asks when it isn’t sure. AI can chat, but it can’t pick who gets paid or move a cent.</p>
        <div className="understand-try">{TRY.map((item) => <button key={item} type="button" aria-pressed={text === item} onClick={() => setText(item)}>{item}</button>)}</div>
      </div>
      <div className="understand-box">
        <input value={text} maxLength={200} aria-label="Type a sentence" onChange={(event) => setText(event.target.value)} />
        <dl aria-live="polite" key={`${read.kind}${read.amount ?? ""}${read.recipientInput ?? ""}`}>
          <div className={read.amount ? "known" : ""}><dt>How much</dt><dd>{read.amount ? `${read.amount} USDC` : "Not said"}</dd></div>
          <div className={read.recipientInput ? "known" : ""}><dt>Who</dt><dd>{read.recipientInput ? read.recipientInput.length > 24 ? `${read.recipientInput.slice(0, 8)}…${read.recipientInput.slice(-6)}` : read.recipientInput : "Not said"}</dd></div>
          <div className={read.requestedSourceNetwork ? "known" : ""}><dt>From</dt><dd>{read.requestedSourceNetwork ? NETWORK[read.requestedSourceNetwork] : payment ? "Telya finds it" : "Not said"}</dd></div>
        </dl>
        <p className={payment ? "yes" : asks ? "ask" : ""}>{answer}</p>
        {payment && <button type="button" className="button" onClick={() => {
          try { window.sessionStorage.setItem(DRAFT_KEY, text.trim()); } catch { /* the words are a convenience */ }
          window.location.assign("/app");
        }}>Try it in Telya<ArrowRight aria-hidden="true" /></button>}
      </div>
    </section>
  );
}
