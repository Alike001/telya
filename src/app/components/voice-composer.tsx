"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, AudioLines, Loader2 } from "lucide-react";

export function VoiceComposer({ onSend, onTalk, isProcessing = false }: {
  readonly onSend: (text: string) => void;
  readonly onTalk: () => void;
  readonly isProcessing?: boolean;
}) {
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function prefill(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== "string" || !detail.trim() || detail.length > 200) return;
      setInput(detail.trim());
      inputRef.current?.focus();
    }
    window.addEventListener("telya:prefill-payment", prefill);
    return () => window.removeEventListener("telya:prefill-payment", prefill);
  }, []);

  return (
    <form className="composer-box" onSubmit={(event) => {
      event.preventDefault();
      const text = input.trim();
      if (!text || isProcessing) return;
      onSend(text);
      setInput("");
    }}>
      <input ref={inputRef} type="text" className="composer-input" aria-label="Message Telya" autoComplete="off"
        maxLength={1_000} placeholder="Send money, or ask anything" value={input}
        onChange={(event) => setInput(event.target.value)} />
      {input.trim() || isProcessing ? (
        <button type="submit" className="composer-send-btn" disabled={isProcessing} aria-label="Send">
          {isProcessing ? <Loader2 className="send-icon spinner" /> : <ArrowUp className="send-icon" />}
        </button>
      ) : (
        <button type="button" className="composer-talk" onClick={onTalk} aria-label="Talk to Telya"><AudioLines aria-hidden="true" /></button>
      )}
    </form>
  );
}
