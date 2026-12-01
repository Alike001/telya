"use client";

import { useState } from "react";
import { Bot, Check, X } from "lucide-react";

const STORIES = [
  { who: "Chidi", title: "The jollof debt", said: "Send Ama 12 USDC. Tell her I still say Nigerian jollof is better.",
    telya: "12 USDC to @ama, ready. The money I can deliver. The argument you’ll have to lose yourself.", end: "Delivered. Friendship pending.", ok: true },
  { who: "Auntie Bisi", title: "The ‘Friday’ promise", said: "I will pay you on Friday.",
    telya: "Which Friday? I follow payments, not promises.", end: "Auntie paid in 6 seconds. Everybody is still in shock.", ok: true },
  { who: "The agent", title: "The big spender", said: "I found an excellent deal. I need 800 USDC.",
    telya: "Your pass has 10 USDC. Stellar says sit down.", end: "Refused. Nothing moved, not even eyebrows.", ok: false },
  { who: "Kofi", title: "The wrong Emeka", said: "Send 5 to Emeka and 3 to the other Emeka.",
    telya: "One person at a time, please, and I need a username. “The tall one” is not a username.", end: "No Emeka was harmed.", ok: false },
] as const;

/** Made-up people. The rules they run into are the product's real ones. */
export function Stories() {
  const [open, setOpen] = useState(0);
  const story = STORIES[open]!;
  return (
    <section className="stories" aria-label="Stories">
      <h2>Money is serious.<br />People are not.</h2>
      <div className="stories-stage" key={open}>
        <p className="stories-said"><b>{story.who}</b>{story.said}</p>
        <p className="stories-telya">{story.telya}</p>
        <p className={`stories-end ${story.ok ? "ok" : ""}`}>{story.ok ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}{story.end}</p>
      </div>
      <div className="stories-pick" role="group" aria-label="Choose a story">
        {STORIES.map((item, index) => <button key={item.title} type="button" aria-pressed={index === open} onClick={() => setOpen(index)}>{item.who === "The agent" && <Bot aria-hidden="true" />}{item.title}</button>)}
      </div>
    </section>
  );
}
