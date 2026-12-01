"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, ChevronLeft, Loader2, Minus, RefreshCw, TriangleAlert, X } from "lucide-react";

import { hasArrived, payeeName, type PersistedPayment, type PersistedPaymentEvent } from "../../domain/payment-activity";
import { isFastReview } from "../../domain/circle-fast";
import { displayAmount } from "../../domain/pending-payment";
import { computePaymentTimeline, formatDuration } from "../../domain/payment-timeline";

const ROUTE: Record<PersistedPayment["route"]["id"], string> = {
  stellar_to_stellar: "On Stellar", base_to_base: "On Base",
  base_to_stellar_cctp: "Base to Stellar, by Circle", stellar_to_base_cctp: "Stellar to Base, by Circle",
};

/** One payment: what happened to it, in one glance, then each step with its proof. */
export function PaymentProgressTimeline({ payment, events, onRefresh, onViewReceipt, onClose }: {
  readonly payment: PersistedPayment;
  readonly events: readonly PersistedPaymentEvent[];
  readonly onRefresh?: () => Promise<void>;
  readonly onViewReceipt?: () => void;
  readonly onClose?: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const settled = payment.status === "completed" || payment.status === "failed";
  useEffect(() => {
    if (settled) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [settled]);
  const timeline = computePaymentTimeline(payment, events, now);
  const arrived = hasArrived(payment);
  const unsent = !payment.sourceTransaction && !payment.destinationTransaction;
  const unfinished = !settled && unsent && (payment.status === "awaiting_confirmation" || payment.status === "authorized");
  const failed = timeline.steps.find((step) => step.status === "failed");
  const state = payment.status === "completed" ? { tone: "good", title: "Delivered", text: `Finished in ${formatDuration(timeline.elapsedSeconds)}. The right person has the exact amount.` }
    : payment.status === "failed" ? { tone: "bad", title: "It stopped", text: `${failed ? `At “${failed.title}”. ` : ""}${timeline.failureReason ?? ""}` }
    : arrived ? { tone: "good", title: "They have it", text: "It’s in their wallet. Base is making it permanent, usually in about 20 minutes." }
    : payment.byAgent && unfinished ? { tone: "calm", title: "Not paid", text: "The agent didn’t pay this, or Stellar refused it. Nothing moved, and nothing is waiting." }
    : payment.status === "awaiting_confirmation" ? { tone: "calm", title: "Waiting for you", text: "Nothing has moved. Approve it in the chat." }
    : unfinished ? { tone: "calm", title: "Not finished", text: "You approved it, but Telya has no transaction. Check your wallet before asking again." }
    : timeline.isStalled ? { tone: "warn", title: "Taking longer than usual", text: "Nothing is lost. The proof below shows where it is. Don’t send it again." }
    : { tone: "calm", title: "On its way", text: isFastReview(payment) ? "Circle is carrying it. Usually about a minute." : payment.route.sourceNetwork === "base" ? "Base takes about 20 minutes. You can leave this page." : "This usually takes a few seconds." };

  async function refresh() {
    if (!onRefresh || busy) return;
    setBusy(true);
    try { await onRefresh(); } finally { setBusy(false); }
  }

  return (
    <article className="delivery" aria-label="Payment">
      <header>
        {onClose && <button type="button" className="icon-button" onClick={onClose} aria-label="All payments"><ChevronLeft aria-hidden="true" /></button>}
        <span>{ROUTE[payment.route.id]}</span>
        {onRefresh && !settled && <button type="button" className="icon-button" onClick={() => { void refresh(); }} disabled={busy} aria-label="Check now"><RefreshCw className={busy ? "spin" : ""} aria-hidden="true" /></button>}
      </header>
      <div className={`delivery-state ${state.tone}`} role="status">
        <span className="delivery-mark" aria-hidden="true">{state.tone === "good" ? <Check /> : state.tone === "bad" ? <X /> : state.tone === "warn" ? <TriangleAlert /> : unfinished ? <Minus /> : <Loader2 className="spinner" />}</span>
        <p className="review-amount tabular">{displayAmount(payment.expectedAmount)} USDC</p>
        <p className="delivery-to">to <span title={payment.recipientAddress}>{payeeName(payment)}</span></p>
        <strong>{state.title}</strong>
        <p>{state.text}</p>
        {onViewReceipt && <button type="button" className="button" onClick={onViewReceipt}>View receipt</button>}
      </div>
      {!unfinished && (
        <ol className="delivery-steps">
          {timeline.steps.map((step) => {
            // Arrival is proven before permanence, so "sent" is already behind it.
            const done = step.status === "completed" || (arrived && step.stage === "submitted");
            const current = !done && (step.status === "current" || step.status === "stalled" || (arrived && step.stage === "destination_confirmed"));
            return (
              <li key={step.id} className={done ? "done" : step.status === "failed" ? "failed" : current ? "now" : ""}>
                <i aria-hidden="true">{done ? <Check /> : step.status === "failed" ? <X /> : null}</i>
                <div><strong>{step.title}</strong><p>{step.status === "failed" && step.errorMessage ? step.errorMessage : step.description}</p></div>
                {step.explorerUrl && <a href={step.explorerUrl} target="_blank" rel="noreferrer">Proof<ArrowUpRight aria-hidden="true" /></a>}
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
}
