"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Check, Copy, Download, MessageCircle, X } from "lucide-react";

import { Logo } from "./logo";
import { drawReceipt, receiptText } from "./receipt-image";

export type ReceiptView = {
  readonly amount: string;
  /** For example "to @kola" or "from @ada". */
  readonly who: string;
  readonly headline: string;
  readonly at: string | null;
  readonly rows: readonly (readonly [string, string])[];
  readonly steps: readonly string[];
  readonly proofUrl: string;
  readonly hash: string;
};

/** What happened, step by step, with a receipt to keep. Only facts already confirmed on the network. */
export function SimpleReceipt({ view, onClose }: { readonly view: ReceiptView; readonly onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const when = view.at ? new Date(view.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "On Stellar testnet";
  const rows = [...view.rows, ["Proof", `${view.hash.slice(0, 8)}…${view.hash.slice(-8)}`] as const];
  const facts = { amount: view.amount, to: view.who.replace(/^to /, ""), line: `${view.headline} ${view.who}`, headline: view.headline, when, rows };
  const text = receiptText(facts, view.proofUrl);
  const say = (words: string) => { setNotice(words); setTimeout(() => setNotice(""), 2_400); };
  async function save() {
    try {
      const url = URL.createObjectURL(await drawReceipt(facts));
      Object.assign(document.createElement("a"), { href: url, download: `telya-receipt-${view.hash.slice(0, 8)}.png` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      say("Saved as a picture");
    } catch { say("It couldn’t be saved here"); }
  }
  return createPortal(
    <dialog ref={ref} className="receipt" aria-label="Receipt" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="receipt-paper">
        <header><Logo /><button type="button" className="icon-button" onClick={onClose} aria-label="Close receipt"><X aria-hidden="true" /></button></header>
        <div className="receipt-top"><span className="final" aria-hidden="true"><Check /></span><p className="review-amount tabular">{view.amount} USDC</p><strong>{view.headline} {view.who}</strong><p>{when}</p></div>
        <ol className="receipt-steps">{view.steps.map((step) => <li key={step}><Check aria-hidden="true" />{step}</li>)}</ol>
        <dl>{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{name === "Proof" ? <a href={view.proofUrl} target="_blank" rel="noreferrer">{value}<ArrowUpRight aria-hidden="true" /></a> : value}</dd></div>)}</dl>
        <p className="receipt-note">Testnet. No real money moved.</p>
        <footer>
          <button type="button" onClick={() => { void navigator.clipboard.writeText(text).then(() => say("Receipt copied")).catch(() => say("It couldn’t be copied here")); }}><Copy aria-hidden="true" />Copy</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a>
          <button type="button" onClick={() => { void save(); }}><Download aria-hidden="true" />Save</button>
        </footer>
        <p className="receipt-said" role="status">{notice}</p>
      </div>
    </dialog>, document.body);
}
