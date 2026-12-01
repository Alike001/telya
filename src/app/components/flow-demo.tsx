"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { AudioLines, Bot, Check, Fingerprint, Pause, Play, X } from "lucide-react";

import { Logo } from "./logo";

type Scene = { readonly title: string; readonly you?: string; readonly telya?: string; readonly view: "ask" | "card" | "touch" | "move" | "done" | "pass" | "refused" };
type Flow = { readonly name: string; readonly amount: string; readonly steps: readonly string[]; readonly scenes: readonly Scene[] };

const FLOWS: readonly Flow[] = [
  { name: "Pay a friend", amount: "25", steps: ["Approved", "Sent", "Delivered"], scenes: [
    { title: "Ada asks", you: "Send 25 USDC to Kola", view: "ask" },
    { title: "Telya prepares it", you: "Send 25 USDC to Kola", telya: "Found Kola. Here it is.", view: "card" },
    { title: "Ada approves", view: "touch" },
    { title: "It moves, in seconds", view: "move" },
    { title: "Kola has it", view: "done" },
  ] },
  { name: "Across networks", amount: "40", steps: ["Left Base", "Confirmed by Circle", "On Stellar"], scenes: [
    { title: "Ada’s money is on Base", you: "Pay Kola 40 from Base", view: "ask" },
    { title: "Telya finds the way", you: "Pay Kola 40 from Base", telya: "Kola receives on Stellar. Circle will carry it.", view: "card" },
    { title: "Ada approves once", view: "touch" },
    { title: "Every step is shown", view: "move" },
    { title: "About 20 minutes later", view: "done" },
  ] },
  { name: "Let an agent pay", amount: "4", steps: ["Within the pass", "Sent", "Delivered"], scenes: [
    { title: "Ada gives an allowance", view: "pass" },
    { title: "Ada approves it", view: "touch" },
    { title: "The agent pays Kola", telya: "Paying Kola 4 USDC from the pass.", view: "move" },
    { title: "Kola has it", view: "done" },
    { title: "Too much is refused", telya: "The agent tried to pay 8 USDC.", view: "refused" },
  ] },
];

/** The product, acted out. Every screen here is an illustration and says so. */
export function FlowDemo() {
  const [flow, setFlow] = useState(0);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false); }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setStep((value) => (value + 1) % FLOWS[flow]!.scenes.length), step === 4 ? 4_200 : 2_600);
    return () => clearTimeout(timer);
  }, [flow, playing, step]);
  const active = FLOWS[flow]!;
  const scene = active.scenes[step]!;
  const agent = flow === 2;
  const paid = scene.view === "done";
  return (
    <figure className="demo" id="how" aria-label="Illustration of how Telya works">
      <div className="demo-tabs" role="group" aria-label="Choose an example">
        {FLOWS.map((item, index) => <button key={item.name} type="button" aria-pressed={index === flow} onClick={() => { setFlow(index); setStep(0); }}>{item.name}</button>)}
      </div>
      <div className="demo-stage">
        <div className={`demo-person ${!paid ? "lit" : ""}`}>
          <Image src="/people/sender.jpg" alt="" width={640} height={768} priority sizes="(max-width: 860px) 44vw, 360px" />
          <span>Ada</span>
          {scene.view === "ask" && <p key={`${flow}-say`}><AudioLines aria-hidden="true" />“{scene.you}”</p>}
          {scene.view === "touch" && <p key={`${flow}-touch`}><Fingerprint aria-hidden="true" />Approved with a touch</p>}
        </div>
        <div className="demo-phone" aria-live="off">
          <div className="demo-phone-top"><Logo /></div>
          <div className="demo-screen" key={`${flow}-${step}`}>
            {scene.you && <p className="demo-you">{scene.you}</p>}
            {scene.telya && <p className="demo-telya">{scene.telya}</p>}
            {scene.view === "ask" && <div className="demo-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>}
            {scene.view === "card" && <div className="demo-card"><b>{active.amount} USDC</b><span>to @kola on Stellar</span><em><Fingerprint aria-hidden="true" />Approve</em></div>}
            {scene.view === "touch" && <div className="demo-touch"><Fingerprint aria-hidden="true" /><b>{agent ? "Allow 10 USDC for 24 hours" : `Approve ${active.amount} USDC`}</b></div>}
            {scene.view === "move" && <div className="demo-move"><b>{active.amount} USDC</b><ol>{active.steps.map((name, index) => <li key={name} style={{ animationDelay: `${0.35 + index * 0.6}s` }}><Check aria-hidden="true" />{name}</li>)}</ol></div>}
            {scene.view === "done" && <div className="demo-receipt"><span><Check aria-hidden="true" /></span><b>{active.amount} USDC</b><strong>Delivered</strong><dl><div><dt>To</dt><dd>@kola</dd></div><div><dt>Fee</dt><dd>{flow === 1 ? "Network gas" : "Covered"}</dd></div></dl></div>}
            {scene.view === "pass" && <div className="demo-card"><Bot aria-hidden="true" /><b>10 USDC</b><span>for 24 hours</span><em>Give this allowance</em></div>}
            {scene.view === "refused" && <div className="demo-receipt no"><span><X aria-hidden="true" /></span><b>8 USDC</b><strong>Refused by Stellar</strong><p>Only 6 of the 10 is left. Nothing moved.</p></div>}
          </div>
        </div>
        <div className={`demo-person ${paid ? "lit" : ""}`}>
          <Image src="/people/receiver.jpg" alt="" width={640} height={768} priority sizes="(max-width: 860px) 44vw, 360px" />
          <span>Kola</span>
          {scene.view === "done" && <p key={`${flow}-got`} className="got"><Check aria-hidden="true" />{active.amount} USDC from {agent ? "Ada’s agent" : "Ada"}</p>}
        </div>
      </div>
      <div className="demo-steps">
        <button type="button" className="demo-play" onClick={() => setPlaying((value) => !value)} aria-label={playing ? "Pause" : "Play"}>{playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
        <ol>{active.scenes.map((item, index) => <li key={item.title}><button type="button" aria-current={index === step ? "step" : undefined} onClick={() => { setStep(index); setPlaying(false); }}>{item.title}</button></li>)}</ol>
      </div>
      <figcaption>Illustration. Not a live payment. Photos from Pexels.</figcaption>
    </figure>
  );
}
