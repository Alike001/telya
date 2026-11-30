"use client";

import { useState } from "react";
import { ArrowUp } from "lucide-react";
import { DRAFT_KEY } from "../sign-in";

const EXAMPLES = ["Send 5 USDC to @ada", "Where is my money?", "What can you do?"] as const;

/** The product's first action is the page's first action. */
export function HeroAsk() {
  const [text, setText] = useState("");
  function open(value: string) {
    try {
      if (value.trim()) window.sessionStorage.setItem(DRAFT_KEY, value.trim().slice(0, 200));
    } catch { /* the words are a convenience */ }
    window.location.assign("/app");
  }
  return (
    <div className="hero-ask">
      <form onSubmit={(event) => { event.preventDefault(); open(text); }}>
        <input value={text} onChange={(event) => setText(event.target.value)} maxLength={200} aria-label="Who would you like to pay?" placeholder="Send 5 USDC to @ada" autoComplete="off" />
        <button type="submit" aria-label="Continue in Telya"><ArrowUp aria-hidden="true" /></button>
      </form>
      <div>{EXAMPLES.map((example) => <button key={example} type="button" onClick={() => open(example)}>{example}</button>)}</div>
    </div>
  );
}
