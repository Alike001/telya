"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, Download, MessageCircle, Share2, X } from "lucide-react";

import { hasArrived, payeeName, type PersistedPayment } from "../../domain/payment-activity";
import { displayAmount, displayFee } from "../../domain/pending-payment";
import { buildPaymentReceipt } from "../../domain/payment-timeline";
import { drawReceipt, receiptText } from "./receipt-image";
import { Logo } from "./logo";

const ROUTE: Record<PersistedPayment["route"]["id"], string> = {
  stellar_to_stellar: "Direct on Stellar", base_to_base: "Direct on Base",
  base_to_stellar_cctp: "Base to Stellar, by Circle", stellar_to_base_cctp: "Stellar to Base, by Circle",
};

/** Only verified facts. Before finality it says so, and never says delivered. */
export function PaymentReceiptModal({ payment, onClose }: {
  readonly payment: PersistedPayment;
  readonly onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setCanShare(typeof navigator.share === "function"); }, []);
  const receipt = buildPaymentReceipt(payment, payment.events);
  if (!receipt && !hasArrived(payment)) return null;
  const amount = displayAmount(receipt?.verifiedAmount ?? payment.expectedAmount);
  const proof = payment.destinationTransaction;
  const when = new Date(receipt?.completedAt ?? payment.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const headline = receipt ? "Delivered" : "Received, becoming permanent";

  const facts = {
    amount, to: payeeName(payment), headline, when,
    rows: [
      ["How", ROUTE[payment.route.id]] as const,
      ["Network fee", payment.fees.length === 0 ? "Covered by Telya" : "Paid in test ETH"] as const,
      ...payment.fees.filter((fee) => fee.kind === "provider").map((fee) => ["Circle fee", fee.amount === "0" ? "Free" : displayFee(fee.amount, fee.asset)] as const),
      ...(receipt ? [["Took", receipt.durationFormatted] as const] : []),
      ...(proof ? [["Proof", `${proof.txHash.slice(0, 8)}…${proof.txHash.slice(-8)}`] as const] : []),
      ["Reference", payment.id.slice(0, 8)] as const,
    ],
  };
  const text = receiptText(facts, proof?.explorerUrl ?? null);

  async function picture(): Promise<File> {
    return new File([await drawReceipt(facts)], `telya-receipt-${payment.id.slice(0, 8)}.png`, { type: "image/png" });
  }

  function say(words: string) {
    setNotice(words);
    setTimeout(() => setNotice(""), 2_400);
  }

  async function save() {
    try {
      const file = await picture();
      const url = URL.createObjectURL(file);
      Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      say("Saved as a picture");
    } catch { say("It couldn’t be saved here"); }
  }

  async function share() {
    try {
      const file = await picture();
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      if (typeof navigator.share === "function") { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      say("Receipt copied");
    } catch (error) {
      if ((error as { name?: string }).name !== "AbortError") say("Sharing isn’t available here");
    }
  }

  return (
    <dialog ref={ref} className="receipt" aria-label="Receipt" onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="receipt-paper">
        <header><Logo /><button type="button" className="icon-button" onClick={onClose} aria-label="Close receipt"><X aria-hidden="true" /></button></header>
        <div className="receipt-top">
          <span className={receipt ? "final" : ""} aria-hidden="true"><Check /></span>
          <p className="review-amount tabular">{amount} USDC</p>
          <strong>{headline}</strong><p>{when}</p>
        </div>
        <dl>
          <div><dt>To</dt><dd title={payment.recipientAddress}>{payeeName(payment)}</dd></div>
          <div><dt>How</dt><dd>{ROUTE[payment.route.id]}</dd></div>
          {payment.fees.length === 0
            ? <div><dt>Network fee</dt><dd>Covered by Telya</dd></div>
            : payment.fees.map((fee) => <div key={`${fee.kind}:${fee.label}`}><dt>{fee.kind === "network" ? "Network fee (estimate)" : fee.label}</dt><dd>{fee.amount === "0" ? "Free" : displayFee(fee.amount, fee.asset)}</dd></div>)}
          {receipt && <div><dt>Took</dt><dd>{receipt.durationFormatted}</dd></div>}
          {payment.sourceTransaction && <div><dt>Sent</dt><dd><a href={payment.sourceTransaction.explorerUrl} target="_blank" rel="noreferrer">See proof<ArrowUpRight aria-hidden="true" /></a></dd></div>}
          {proof && <div><dt>Received</dt><dd><a href={proof.explorerUrl} target="_blank" rel="noreferrer">See proof<ArrowUpRight aria-hidden="true" /></a></dd></div>}
          <div><dt>Reference</dt><dd>{payment.id.slice(0, 8)}</dd></div>
        </dl>
        <p className="receipt-note">Testnet. No real money moved.</p>
        <footer>
          <button type="button" onClick={() => { void share(); }}>{canShare ? <Share2 aria-hidden="true" /> : <Copy aria-hidden="true" />}{canShare ? "Share" : "Copy"}</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a>
          <button type="button" onClick={() => { void save(); }}><Download aria-hidden="true" />Save</button>
        </footer>
        <p className="receipt-said" role="status">{notice}</p>
      </div>
    </dialog>
  );
}
