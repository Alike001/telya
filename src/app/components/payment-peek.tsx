"use client";

import { useEffect, useRef, useState } from "react";

import { hasArrived, payeeName, parsePaymentActivityDetail, type PersistedPayment } from "../../domain/payment-activity";
import { displayAmount, isActionable } from "../../domain/pending-payment";
import type { AuthenticatedRequest } from "./conversation-payment-execution";
import { openPayment } from "./open-payment";
import { Journey } from "./journey";

/** A payment mentioned earlier in a chat, shown as it really is now. */
export function PaymentPeek({ id, request, onReview }: {
  readonly id: string;
  readonly request: () => Promise<AuthenticatedRequest>;
  readonly onReview: (id: string) => void;
}) {
  const [payment, setPayment] = useState<PersistedPayment | null>(null);
  const [problem, setProblem] = useState(false);
  const latest = useRef(request);
  latest.current = request;
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await (await latest.current())(`/api/payments?id=${encodeURIComponent(id)}`, { cache: "no-store" });
        const found = response.ok ? parsePaymentActivityDetail(await response.json()) : null;
        if (!active) return;
        if (found) setPayment(found);
        setProblem(!found);
      } catch {
        if (active) setProblem(true);
      }
    }
    void load();
    const again = () => { void load(); };
    window.addEventListener("telya:payment-changed", again);
    return () => { active = false; window.removeEventListener("telya:payment-changed", again); };
  }, [id]);
  if (!payment) return <div className="peek" role="status">{problem ? "This payment can’t be checked right now." : "Checking this payment…"}</div>;
  const actionable = isActionable({
    status: payment.status, routeId: payment.route.id, createdAt: payment.createdAt, byAgent: payment.byAgent === true,
    sourceTransactionHash: payment.sourceTransaction, destinationTransactionHash: payment.destinationTransaction,
  });
  const ended = !actionable && (payment.status === "awaiting_confirmation" || payment.status === "authorized");
  return (
    <div className="peek">
      <p><strong className="tabular">{displayAmount(payment.expectedAmount)} USDC</strong> to {payeeName(payment)}</p>
      {actionable ? <span>Waiting for your approval.</span> : ended ? <span>{payment.byAgent ? "The agent didn’t pay this. Nothing moved." : "Not finished. Telya has no transaction for it."}</span>
        : <Journey source={payment.route.sourceNetwork} destination={payment.route.destinationNetwork} status={payment.status} compact {...(hasArrived(payment) && payment.status !== "completed" ? { text: "They have it. Becoming permanent" } : {})} />}
      {actionable ? <button type="button" className="button" onClick={() => onReview(id)}>Review and approve</button>
        : !ended && <button type="button" className="text-link" onClick={() => openPayment(id)}>{hasArrived(payment) ? "View receipt" : "Details"}</button>}
    </div>
  );
}
