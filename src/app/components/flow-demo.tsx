"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Check, Fingerprint, Pause, Play, Volume2, VolumeX, X } from "lucide-react";

import { speakResponse, stopSpeechResponse } from "../../voice/speech-response";

import { Logo } from "./logo";

type Scene = { readonly title: string; readonly line: string; readonly you?: string; readonly telya?: string; readonly view: "ask" | "card" | "touch" | "move" | "done" | "pass" | "refused" };
type Flow = { readonly name: string; readonly amount: string; readonly steps: readonly string[]; readonly scenes: readonly Scene[] };

const FLOWS: readonly Flow[] = [
  { name: "Pay a friend", amount: "25", steps: ["Approved", "Sent", "Delivered"], scenes: [
    { title: "Ada asks", line: "Ada says: send twenty five dollars to Kola.", you: "Send 25 USDC to Kola", view: "ask" },
    { title: "Telya prepares it", line: "Telya finds Kola, and shows her exactly what will happen.", you: "Send 25 USDC to Kola", telya: "Found Kola. Here it is.", view: "card" },
    { title: "Ada approves", line: "She approves with her fingerprint. No password, no seed phrase.", view: "touch" },
    { title: "It moves, in seconds", line: "On Stellar it takes seconds, and Telya covers the network fee.", view: "move" },
    { title: "Kola has it", line: "Kola has it. And there is a receipt anyone can check.", view: "done" },
  ] },
  { name: "Across networks", amount: "40", steps: ["Left Base", "Confirmed by Circle", "On Stellar"], scenes: [
    { title: "Ada’s money is on Base", line: "Ada’s money is on Base, but Kola is on Stellar.", you: "Pay Kola 40 from Base", view: "ask" },
    { title: "Telya finds the way", line: "Telya finds the way across. Ada picks fast, or free.", you: "Pay Kola 40 from Base", telya: "Kola receives on Stellar. Circle will carry it.", view: "card" },
    { title: "Ada approves once", line: "She approves in her wallet.", view: "touch" },
    { title: "Every step is shown", line: "Every step is shown as it really happens.", view: "move" },
    { title: "Fast, or free", line: "And Kola gets the exact amount. Same person, same proof.", view: "done" },
  ] },
  { name: "Let an agent pay", amount: "4", steps: ["Within the pass", "Sent", "Delivered"], scenes: [
    { title: "Ada gives an allowance", line: "Ada gives an A I agent ten dollars, for one day.", view: "pass" },
    { title: "Ada approves it", line: "She approves it once.", view: "touch" },
    { title: "The agent pays Kola", line: "The agent pays Kola four dollars by itself.", telya: "Paying Kola 4 USDC from the pass.", view: "move" },
    { title: "Kola has it", line: "Kola has it. And there is a receipt anyone can check.", view: "done" },
    { title: "Too much is refused", line: "Then it tries to pay eight. Stellar itself refuses.", telya: "The agent tried to pay 8 USDC.", view: "refused" },
  ] },
];

/** The product, acted out. Every screen here is an illustration and says so. */
export function FlowDemo() {
  const [flow, setFlow] = useState(0);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [sound, setSound] = useState(false);
  const [spoken, setSpoken] = useState(0);
  useEffect(() => { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false); }, []);
  useEffect(() => {
    // With sound on, the story waits for each line to finish.
    if (!playing || sound) return;
    const timer = setTimeout(() => setStep((value) => (value + 1) % FLOWS[flow]!.scenes.length), step === 4 ? 4_200 : 2_600);
    return () => clearTimeout(timer);
  }, [flow, playing, sound, step]);
  useEffect(() => {
    if (!sound) return;
    let current = true;
    void speakResponse(FLOWS[flow]!.scenes[step]!.line).catch(() => setSound(false)).then(() => {
      if (current && playing) setTimeout(() => { if (current) { setStep((value) => (value + 1) % FLOWS[flow]!.scenes.length); setSpoken((count) => count + 1); } }, 350);
    });
    return () => { current = false; stopSpeechResponse(); };
  }, [flow, playing, sound, spoken, step]);
  // Scrolling away ends the voice and the story. A page that keeps talking is rude.
  const stage = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = stage.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const watcher = new IntersectionObserver(([entry]) => { if (!entry?.isIntersecting) { setSound(false); stopSpeechResponse(); } }, { threshold: 0.25 });
    watcher.observe(element);
    const hide = () => { if (document.hidden) { setSound(false); stopSpeechResponse(); } };
    document.addEventListener("visibilitychange", hide);
    return () => { watcher.disconnect(); document.removeEventListener("visibilitychange", hide); stopSpeechResponse(); };
  }, []);
  const active = FLOWS[flow]!;
  const scene = active.scenes[step]!;
  const agent = flow === 2;
  return (
    <figure ref={stage} className="demo" id="how" aria-label="Illustration of how Telya works">
      <h2>See where the money is, every step.</h2>
      <div className="demo-tabs" role="group" aria-label="Choose an example">
        {FLOWS.map((item, index) => <button key={item.name} type="button" aria-pressed={index === flow} onClick={() => { setFlow(index); setStep(0); }}>{item.name}</button>)}
      </div>
      <div className="demo-stage">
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
      </div>
      <div className="demo-steps">
        <button type="button" className="demo-play" onClick={() => setPlaying((value) => !value)} aria-label={playing ? "Pause" : "Play"}>{playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
        <button type="button" className={`demo-play ${sound ? "on" : ""}`} aria-pressed={sound} aria-label={sound ? "Turn the story’s voice off" : "Hear the story"} onClick={() => setSound((value) => !value)}>{sound ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}</button>
        <ol>{active.scenes.map((item, index) => <li key={item.title}><button type="button" aria-current={index === step ? "step" : undefined} onClick={() => { setStep(index); setPlaying(false); }}>{item.title}<small>{item.line.replace("A I", "AI")}</small></button></li>)}</ol>
      </div>
    </figure>
  );
}
