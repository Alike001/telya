"use client";

import { useEffect, useRef, useState } from "react";
import type { SmartAccountKit } from "smart-account-kit";
import { ArrowUpRight, Bot, CheckCircle2, Loader2, RefreshCw } from "lucide-react";

import type { ActiveAgentPass } from "../../stellar/agent-pass";
import { getExplorerUrl } from "../../domain/payment-timeline";
import type {
  PaymentExecutionResult,
  PaymentReview,
} from "./conversation-payment";
import { reconcileConversationPayment } from "./conversation-payment-execution";
import {
  executeAgentPassPayment,
  prepareAgentPassPayment,
} from "./agent-pass-payment-execution";
import { displayAmount, displayFee } from "../../domain/pending-payment";
import { runPaymentActionOnce } from "./payment-action-guard";
import {
  agentPassBrowserSessionKey,
  shouldRefreshAgentPassAfterPayment,
} from "./agent-pass-browser-session";
import { createSessionRequestGuard, type SessionRequestGuard } from "../session-request-guard";

type Request = (input: string, init?: RequestInit) => Promise<Response>;

/** "webghost" and "@webghost" are the same person. */
function payee(value: string): string {
  const text = value.trim();
  return /^[a-z0-9_]{3,30}$/i.test(text) ? `@${text}` : text;
}

export function AgentPassSpendPanel({
  session,
  captureRequest,
  onStatusChanged,
  remaining,
}: {
  readonly session: {
    readonly kit: SmartAccountKit;
    readonly pass: ActiveAgentPass;
    readonly tokenContract: string;
  } | null;
  readonly captureRequest: () => Promise<Request>;
  readonly onStatusChanged: () => Promise<void>;
  readonly remaining: string;
}) {
  const [recipientInput, setRecipientInput] = useState("");
  const [amount, setAmount] = useState("0.1");
  const [review, setReview] = useState<PaymentReview | null>(null);
  const [execution, setExecution] = useState<PaymentExecutionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "reviewing" | "submitting" | "refreshing">("idle");
  const actionGuard = useRef<Promise<PaymentExecutionResult> | null>(null);
  const sessionGuardRef = useRef<SessionRequestGuard | null>(null);
  const sessionKey = agentPassBrowserSessionKey(session?.pass ?? null);

  useEffect(() => {
    sessionGuardRef.current?.cancel();
    sessionGuardRef.current = null;
    actionGuard.current = null;
    setRecipientInput("");
    setAmount("0.1");
    setReview(null);
    setExecution(null);
    setError(null);
    setPhase("idle");
    if (!sessionKey) return;
    const guard = createSessionRequestGuard();
    sessionGuardRef.current = guard;
    return () => {
      guard.cancel();
      if (sessionGuardRef.current === guard) sessionGuardRef.current = null;
    };
  }, [sessionKey]);

  function resetReview() {
    setReview(null);
    setExecution(null);
    setError(null);
  }

  async function prepare(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) return;
    setPhase("reviewing");
    setError(null);
    setExecution(null);
    try {
      const request = await captureRequest();
      const prepared = await prepareAgentPassPayment({ recipientInput: payee(recipientInput), amount, smartAccount: session.pass.smartAccount, request });
      if (!guard.isActive()) return;
      setReview(prepared);
    } catch (cause) {
      if (!guard.isActive()) return;
      setReview(null);
      setError(cause instanceof Error ? cause.message : "The Agent Pass payment review is unavailable.");
    } finally {
      if (guard.isActive()) setPhase("idle");
    }
  }

  async function submit() {
    if (!session || !review) return;
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) return;
    setPhase("submitting");
    setError(null);
    try {
      const result = await runPaymentActionOnce(actionGuard, async () => {
        const request = await captureRequest();
        return executeAgentPassPayment({
          review,
          kit: session.kit,
          pass: session.pass,
          tokenContract: session.tokenContract,
          request,
        });
      });
      if (!guard.isActive()) return;
      setExecution(result);
      if (shouldRefreshAgentPassAfterPayment(result)) await onStatusChanged();
    } catch (cause) {
      if (!guard.isActive()) return;
      setError(cause instanceof Error ? cause.message : "The Agent Pass payment could not be authorized.");
    } finally {
      if (guard.isActive()) setPhase("idle");
    }
  }

  async function refresh() {
    if (!review || !execution || execution.status === "completed" || execution.status === "failed") return;
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) return;
    setPhase("refreshing");
    setError(null);
    try {
      const transactionHash = execution.transactionHash ?? undefined;
      const result = await runPaymentActionOnce(
        actionGuard,
        async () => reconcileConversationPayment(
          review,
          transactionHash,
          await captureRequest(),
        ),
      );
      if (!guard.isActive()) return;
      setExecution(result);
      if (shouldRefreshAgentPassAfterPayment(result)) await onStatusChanged();
    } catch (cause) {
      if (!guard.isActive()) return;
      setError(cause instanceof Error
        ? cause.message
        : "The persisted Agent Pass payment status is unavailable.");
    } finally {
      if (guard.isActive()) setPhase("idle");
    }
  }

  if (!session) {
    return (
      <div className="security-guarantee-box" role="status">
        <Bot className="mini-shield" />
        <p>
          This device has no key for this pass. It was made on another device, or you signed out here, which removes the key. End it and make a new one.
        </p>
      </div>
    );
  }

  return (
    <div className="spending-metric-box" aria-label="Agent Pass payment">
      <div className="metric-labels">
        <span className="metric-label">The agent pays by itself. No passkey.</span>
      </div>

      <form onSubmit={prepare} className="create-pass-form">
        <div className="form-field">
          <label htmlFor="agentRecipient">Who to pay</label>
          <input
            id="agentRecipient"
            type="text"
            value={recipientInput}
            onChange={(event) => { setRecipientInput(event.target.value); resetReview(); }}
            placeholder="@username or Stellar address"
            autoComplete="off"
            required
          />
        </div>
        <div className="form-field">
          <label htmlFor="agentAmount">Amount in USDC</label>
          <input
            id="agentAmount"
            type="number"
            step="0.0000001"
            min="0.0000001"
            value={amount}
            onChange={(event) => { setAmount(event.target.value); resetReview(); }}
            required
          />
        </div>
        {!review && (
          <button type="submit" className="cta-button primary" disabled={phase !== "idle"}>
            {phase === "reviewing"
              ? <><Loader2 className="btn-icon spinner" /> Checking…</>
              : <>Review</>}
          </button>
        )}
      </form>

      {review && !execution && (
        <div className="pass-details-table">
          <div className="detail-row">
            <span className="detail-label">Recipient gets</span>
            <strong>{displayAmount(review.expectedRecipientAmount)} USDC</strong>
          </div>
          <div className="detail-row">
            <span className="detail-label">Paid to</span>
            <span className="detail-value" title={review.recipientAddress}>{payee(recipientInput)} on Stellar</span>
          </div>
          {review.fees.map((fee, index) => (
            <div className="detail-row" key={`${fee.kind}:${fee.label}:${index}`}>
              <span className="detail-label">{fee.label}</span>
              <span className="detail-value">{fee.amount === "0" ? "Free" : displayFee(fee.amount, fee.asset)}</span>
            </div>
          ))}
          <p className="proof-text">
            Nothing has moved yet.
          </p>
          <button
            type="button"
            className="cta-button primary"
            disabled={phase !== "idle"}
            onClick={() => { void submit(); }}
          >
            {phase === "submitting"
              ? <><Loader2 className="btn-icon spinner" /> Agent authorizing…</>
              : <><Bot className="btn-icon" /> Pay with the pass</>}
          </button>
        </div>
      )}

      {execution?.status === "completed" && (
        <div className="pass-banner success" role="status">
          <CheckCircle2 className="banner-icon" />
          <span>
            {displayAmount(execution.verifiedAmount)} USDC delivered. {" "}
            <a href={getExplorerUrl("stellar", execution.transactionHash)} target="_blank" rel="noreferrer">
              Proof <ArrowUpRight className="inline-check" />
            </a>
          </span>
        </div>
      )}
      {execution?.status === "failed" && (
        <div className="pass-no" role="status">
          <strong>Stellar said no.</strong>
          <p>{review && Number(review.expectedRecipientAmount) > Number(remaining)
            ? `The agent asked for ${displayAmount(review.expectedRecipientAmount)} USDC, and only ${displayAmount(remaining)} is left on its pass. Nothing moved.` : execution.message}</p>
        </div>
      )}
      {execution && execution.status !== "completed" && execution.status !== "failed" && (
        <div className="pass-banner success" role="status">
          <span>{execution.message}</span>
        </div>
      )}
      {execution && (execution.status === "pending" || execution.status === "unverified" ||
        execution.status === "status_unknown") && (
        <button type="button" className="cta-button primary" onClick={() => { void refresh(); }} disabled={phase !== "idle"}>
          <RefreshCw className={`btn-icon ${phase === "refreshing" ? "spinner" : ""}`} />
          {phase === "refreshing" ? "Checking…" : "Check again"}
        </button>
      )}
      {execution?.status === "failed" && <button type="button" className="button quiet" onClick={resetReview}>Try another amount</button>}
      {error && <div className="pass-banner error" role="alert">{error}</div>}
    </div>
  );
}
