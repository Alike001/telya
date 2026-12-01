"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { AudioLines, Check, Fingerprint } from "lucide-react";

import { Logo } from "./logo";

/** One payment, acted out on the product's own screen: said, understood, approved, there. */
export function HeroStory() {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setBeat(3); return; }
    const timer = setTimeout(() => setBeat((value) => (value + 1) % 4), [2_600, 2_600, 2_000, 3_800][beat]);
    return () => clearTimeout(timer);
  }, [beat]);
  return (
    <figure className="scene" data-beat={beat} aria-label="Illustration: Ada says pay Kola 25 USDC, approves with a touch, and Kola receives it">
      <div className="scene-photo"><Image src="/people/sender.jpg" alt="" width={640} height={768} priority sizes="(max-width: 860px) 80vw, 420px" /></div>
      <p className="scene-say" aria-hidden="true"><AudioLines />Pay Kola 25 dollars</p>
      <div className="scene-phone" aria-hidden="true">
        <header><Logo /></header>
        <div className="scene-screen" key={beat}>
          {beat === 0 && <><div className="scene-wave"><i /><i /><i /><i /><i /><i /><i /></div><p>Listening…</p></>}
          {beat === 1 && <><span className="scene-face">K</span><b>25 USDC</b><p>to <strong>@kola</strong></p><dl><div><dt>Fee</dt><dd>Covered</dd></div><div><dt>Arrives</dt><dd>In seconds</dd></div></dl><em><Fingerprint />Approve</em></>}
          {beat === 2 && <><Fingerprint className="scene-print" /><b>25 USDC</b><p>Ada’s finger says yes</p></>}
          {beat === 3 && <><span className="scene-tick"><Check /></span><b>25 USDC</b><p><strong>Delivered to Kola</strong></p><dl><div><dt>Person</dt><dd>Checked</dd></div><div><dt>Amount</dt><dd>Exact</dd></div></dl></>}
        </div>
      </div>
      <div className="scene-kola"><Image src="/people/receiver.jpg" alt="" width={640} height={768} sizes="160px" /></div>
      <p className="scene-got" aria-hidden="true"><b>Kola</b>Ah! It don land.</p>
    </figure>
  );
}
