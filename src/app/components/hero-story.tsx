"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Check, Fingerprint } from "lucide-react";

const WORDS = [["Send", ""], ["25 USDC", "much"], ["to", ""], ["@kola", "who"]] as const;

/** A sentence becomes a payment: the words are said, understood, approved, and arrive. */
export function HeroStory() {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setBeat(4); return; }
    const timer = setTimeout(() => setBeat((value) => (value + 1) % 5), [2_000, 1_700, 1_500, 1_900, 3_400][beat]);
    return () => clearTimeout(timer);
  }, [beat]);
  return (
    <figure className="story" data-beat={beat} aria-label="Illustration: Ada says send 25 USDC to Kola, approves with a touch, and Kola receives it">
      <div className="story-ada"><Image src="/people/sender.jpg" alt="" width={640} height={768} priority sizes="(max-width: 860px) 46vw, 300px" /></div>
      <div className="story-kola"><Image src="/people/receiver.jpg" alt="" width={640} height={768} priority sizes="(max-width: 860px) 46vw, 300px" /></div>
      <svg className="story-path" viewBox="0 0 560 470" aria-hidden="true">
        <path className="rail" pathLength="1" d="M196 330 C 240 470, 300 250, 352 356" />
        <path className="sent" pathLength="1" d="M196 330 C 240 470, 300 250, 352 356" />
      </svg>
      <p className="story-say" aria-hidden="true">{WORDS.map(([word, kind], index) => (
        <span key={word} className={kind} style={{ transitionDelay: `${index * 260}ms` }}>{word}</span>))}</p>
      <p className="story-touch" aria-hidden="true"><Fingerprint />Ada approves</p>
      <p className="story-coin" aria-hidden="true">25</p>
      <p className="story-got" aria-hidden="true"><Check /><span><b>25 USDC</b>from Ada</span></p>
      <figcaption>Illustration</figcaption>
    </figure>
  );
}
