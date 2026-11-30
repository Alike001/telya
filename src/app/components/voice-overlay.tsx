"use client";

import { useEffect, useRef, useState } from "react";
import { Keyboard, Mic, MicOff, X } from "lucide-react";

import { listen, type Listener } from "../../voice/listen";
import { speakResponse, stopSpeechResponse } from "../../voice/speech-response";
import { readPreferences } from "./preferences";

type Phase = "starting" | "listening" | "thinking" | "speaking" | "muted" | "error";
export type VoiceAnswer = { readonly text: string; readonly endsTurn: boolean };

const LABEL: Record<Phase, string> = {
  starting: "Getting ready", listening: "Listening", thinking: "Thinking", speaking: "Telya is speaking",
  muted: "Microphone off", error: "Voice stopped",
};

/**
 * A spoken conversation. It uses the same path as typing, and it closes as soon
 * as a payment needs checking: voice can ask, but only a person can approve.
 */
export function VoiceOverlay({ name, transcribe, ask, onClose }: {
  readonly name: string | null;
  readonly transcribe: (audio: Blob) => Promise<string>;
  readonly ask: (text: string) => Promise<VoiceAnswer>;
  readonly onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("starting");
  const [heard, setHeard] = useState("");
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const [muted, setMuted] = useState(false);
  const orbRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const latest = useRef({ transcribe, ask, onClose });
  latest.current = { transcribe, ask, onClose };
  const greeted = useRef(false);

  useEffect(() => { dialogRef.current?.showModal(); }, []);

  useEffect(() => {
    let active = true;
    let listener: Listener | null = null;
    const level = (value: number) => orbRef.current?.style.setProperty("--level", value.toFixed(3));
    async function say(text: string) {
      setSaid(text);
      const preferences = readPreferences();
      if (!preferences.speakReplies) return;
      setPhase("speaking");
      try {
        await speakResponse(text, { voiceName: preferences.voiceName, rate: preferences.rate });
      } catch {
        // The words are on screen; a missing voice must not stop the conversation.
      }
    }
    async function converse() {
      if (!greeted.current) {
        greeted.current = true;
        if (readPreferences().speakFirst) await say(`Hi${name ? ` ${name.replaceAll("_", " ").trim()}` : ""}. Who would you like to pay?`);
      }
      let quiet = 0;
      while (active) {
        setPhase("listening");
        listener = await listen(level);
        if (!active) { listener.stop(); return; }
        const audio = await listener.done;
        listener = null;
        if (!active) return;
        if (!audio) {
          quiet += 1;
          if (quiet >= 2) { setMuted(true); return; }
          continue;
        }
        quiet = 0;
        setPhase("thinking");
        const text = (await latest.current.transcribe(audio)).trim();
        if (!active) return;
        if (!/[\p{L}\p{N}]/u.test(text)) continue;
        setHeard(text);
        const answer = await latest.current.ask(text);
        if (!active) return;
        if (answer.endsTurn) {
          void speakResponse(answer.text, readPreferences()).catch(() => undefined);
          latest.current.onClose();
          return;
        }
        await say(answer.text);
      }
    }
    if (muted) {
      setPhase("muted");
      return;
    }
    converse().catch((error: unknown) => {
      if (!active) return;
      setProblem(error instanceof Error ? error.message : "Voice is unavailable. You can type instead.");
      setPhase("error");
    });
    return () => {
      active = false;
      listener?.stop();
      stopSpeechResponse();
    };
  }, [muted, name]);

  return (
    <dialog ref={dialogRef} className="voice" aria-label="Talk to Telya" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className={`voice-ring ${phase}`} aria-hidden="true" />
      <div className="voice-body">
        <div ref={orbRef} className={`voice-orb ${phase}`} aria-hidden="true"><i /><i /><i /></div>
        <p className="voice-state" role="status">{LABEL[phase]}</p>
        {problem
          ? <p className="voice-said" role="alert">{problem}</p>
          : <>
              {heard && <p className="voice-heard">“{heard}”</p>}
              {said && <p className="voice-said" aria-live="polite">{said}</p>}
              {!heard && !said && <p className="voice-heard">Try “Send one dollar to”, then a username</p>}
            </>}
      </div>
      <div className="voice-controls">
        <button type="button" onClick={onClose} aria-label="Type instead"><Keyboard aria-hidden="true" /></button>
        <button type="button" onClick={() => { setProblem(""); setMuted((value) => phase === "error" ? value : !value); if (phase === "error") { setMuted(true); setTimeout(() => setMuted(false), 50); } }}
          aria-label={muted || phase === "error" ? "Turn microphone on" : "Turn microphone off"} aria-pressed={muted}>
          {muted ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
        </button>
        <button type="button" className="end" onClick={onClose} aria-label="End conversation"><X aria-hidden="true" /></button>
      </div>
      <p className="voice-note">Saying yes never moves money. You approve on screen.</p>
    </dialog>
  );
}
