"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, X } from "lucide-react";

import { hasArrived, type PersistedPayment } from "../../domain/payment-activity";
import { displayAmount, displayFee } from "../../domain/pending-payment";
import { buildPaymentReceipt } from "../../domain/payment-timeline";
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
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const receipt = buildPaymentReceipt(payment, payment.events);
  if (!receipt && !hasArrived(payment)) return null;
  const amount = displayAmount(receipt?.verifiedAmount ?? payment.expectedAmount);
  const proof = payment.destinationTransaction;
  const when = new Date(receipt?.completedAt ?? payment.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const headline = receipt ? "Delivered" : "Received, becoming permanent";

  async function share() {
    const text = `${amount} USDC to ${payment.recipientAddress}. ${headline}, ${when}.${proof ? ` ${proof.explorerUrl}` : ""}`;
    try {
      if (navigator.share) await navigator.share({ title: "Telya receipt", text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2_000);
      }
    } catch { /* closing the share sheet is not a problem */ }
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
          <div><dt>To</dt><dd title={payment.recipientAddress}>{payment.recipientAddress.slice(0, 10)}…{payment.recipientAddress.slice(-8)}</dd></div>
          <div><dt>How</dt><dd>{ROUTE[payment.route.id]}</dd></div>
          {payment.fees.length === 0
            ? <div><dt>Network fee</dt><dd>Covered by Telya</dd></div>
            : payment.fees.map((fee) => <div key={`${fee.kind}:${fee.label}`}><dt>{fee.kind === "network" ? "Network fee (estimate)" : fee.label}</dt><dd>{fee.amount === "0" ? "Free" : displayFee(fee.amount, fee.asset)}</dd></div>)}
          {receipt && <div><dt>Took</dt><dd>{receipt.durationFormatted}</dd></div>}
          {payment.sourceTransaction && <div><dt>Sent</dt><dd><a href={payment.sourceTransaction.explorerUrl} target="_blank" rel="noreferrer">See proof<ArrowUpRight aria-hidden="true" /></a></dd></div>}
          {proof && <div><dt>Received</dt><dd><a href={proof.explorerUrl} target="_blank" rel="noreferrer">See proof<ArrowUpRight aria-hidden="true" /></a></dd></div>}
          <div><dt>Reference</dt><dd>{payment.id.slice(0, 8)}</dd></div>
        </dl>
        <p className="receipt-note">Test network. This money has no real value.</p>
        <footer>
          <button type="button" className="button quiet" onClick={() => window.print()}>Save or print</button>
          <button type="button" className="button" onClick={() => { void share(); }}>{copied ? "Copied" : "Share"}</button>
        </footer>
      </div>
    </dialog>
  );
}
