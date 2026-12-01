"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Fingerprint,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";

import type { PaymentExecutionResult, PaymentReview } from "./conversation-payment";
import { ClearToRetryError } from "./conversation-payment-execution";
import { Delivered } from "./delivered";
import { useStatusPolling } from "./use-status-polling";
import { isFastReview } from "../../domain/circle-fast";
import { displayAmount, displayFee } from "../../domain/pending-payment";
import { openPayment } from "./open-payment";
import { NetworkLogo, UsdcLogo } from "./token-logos";
import { Journey } from "./journey";
import { runPaymentActionOnce } from "./payment-action-guard";

export function PaymentReviewCard({
  review,
  recipientLabel,
  canAuthorize,
  onConnect,
  onConfirm,
  onRefresh,
  onCancel,
  onSpeed,
}: {
  readonly review: PaymentReview;
  readonly recipientLabel: string;
  readonly canAuthorize: boolean;
  readonly onConnect: () => void;
  readonly onConfirm: () => Promise<PaymentExecutionResult>;
  readonly onRefresh: (transactionHash?: string) => Promise<PaymentExecutionResult>;
  readonly onCancel: () => void;
  /** Offered only where the person has a real choice. */
  readonly onSpeed?: (speed: "fast" | "standard") => void;
}) {
  const [phase, setPhase] = useState<"idle" | "authorizing" | "refreshing" | "error">("idle");
  const [execution, setExecution] = useState<PaymentExecutionResult | null>(null);
  const [folded, setFolded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const actionGuard = useRef<Promise<PaymentExecutionResult> | null>(null);
  const operationInFlight = useRef(false);
  const routeLabel = review.routeId === "stellar_to_stellar"
    ? "Direct on Stellar"
    : review.routeId === "stellar_to_base"
      ? "Circle CCTP Standard · Stellar to Base"
    : review.routeId === "base_to_stellar"
      ? "Base to Stellar, by Circle"
    : review.routeId === "base_to_base"
      ? "Direct on Base"
    : review.routeId.replaceAll("_", " ");
  const fast = isFastReview(review);
  const baseSource = review.sourceNetwork === "base";
  const completedExplorer = review.destinationNetwork === "base"
    ? `https://sepolia.basescan.org/tx/${execution?.transactionHash ?? ""}`
    : `https://stellar.expert/explorer/testnet/tx/${execution?.transactionHash ?? ""}`;

  const shortName = recipientLabel.length > 24 ? `${recipientLabel.slice(0, 8)}…${recipientLabel.slice(-6)}` : recipientLabel;
  const journeyStatus = execution?.status === "completed" ? "completed" : execution?.status === "failed" ? "failed" : "submitted";

  async function confirm() {
    if (operationInFlight.current) return;
    operationInFlight.current = true;
    setPhase("authorizing");
    setErrorMessage(null);
    try {
      setExecution(await runPaymentActionOnce(actionGuard, onConfirm));
      setPhase("idle");
    } catch (error) {
      setPhase("error");
      setErrorMessage(error instanceof Error
        ? error.message
        : "Passkey authorization could not be verified. Check payment status before retrying.");
    } finally {
      operationInFlight.current = false;
    }
  }

  async function refresh() {
    if (!execution || operationInFlight.current) return;
    operationInFlight.current = true;
    const transactionHash = execution.transactionHash ?? undefined;
    setPhase("refreshing");
    setErrorMessage(null);
    try {
      setExecution(await runPaymentActionOnce(
        actionGuard,
        () => onRefresh(transactionHash),
      ));
      setPhase("idle");
    } catch (error) {
      setPhase("error");
      if (error instanceof ClearToRetryError) setExecution(null);
      setErrorMessage(error instanceof Error
        ? error.message
        : "The persisted payment status is temporarily unavailable.");
    } finally {
      operationInFlight.current = false;
    }
  }

  // Reconciliation only reads or advances a payment that was already submitted.
  useStatusPolling(
    execution?.status === "pending" && phase !== "refreshing",
    review.sourceNetwork === review.destinationNetwork || fast ? 6_000 : 15_000,
    refresh,
  );

  if (folded && execution) {
    return (
      <div className="peek">
        <p><strong className="tabular">{displayAmount(review.expectedRecipientAmount)} USDC</strong> to {shortName}</p>
        <Journey source={review.sourceNetwork} destination={review.destinationNetwork} status={journeyStatus} compact />
        <button type="button" className="text-link" onClick={() => setFolded(false)}>Show</button>
      </div>
    );
  }
  return (
    <div className="payment-review-card" role="region" aria-label="Payment review">
      <div className="review-summary">
        <span className="avatar big" aria-hidden="true">{recipientLabel.replace(/^@|^0x/, "").slice(0, 1).toUpperCase()}</span>
        <p className="review-amount tabular"><UsdcLogo />{displayAmount(review.expectedRecipientAmount)} USDC</p>
        <p className="review-to">
          to <strong>{shortName}</strong>
          {" "}on <NetworkLogo network={review.destinationNetwork} />{review.destinationNetwork === "stellar" ? "Stellar" : "Base"}
        </p>
      </div>
      {execution?.status === "completed" && <Delivered name={shortName} />}
      {execution && execution.status !== "completed" && <Journey source={review.sourceNetwork} destination={review.destinationNetwork} compact
        status={journeyStatus} />}
      {onSpeed && !execution && (
        <div className="speed" role="group" aria-label="How fast?">
          <button type="button" aria-pressed={fast} disabled={phase === "authorizing"} onClick={() => { if (!fast) onSpeed("fast"); }}><strong>Fast</strong><small>About a minute, tiny fee</small></button>
          <button type="button" aria-pressed={!fast} disabled={phase === "authorizing"} onClick={() => { if (fast) onSpeed("standard"); }}><strong>Free</strong><small>About 20 minutes</small></button>
        </div>
      )}
      {execution?.status !== "completed" && <div className="breakdown-table">
        {/* Never say the same thing twice: the amount and Approve must share the screen. */}
        {!onSpeed && (        <div className="breakdown-row">
          <span className="breakdown-label">Route</span>
          <span className="route-name-pill">{routeLabel}</span>
        </div>)}
        {recipientLabel !== review.recipientAddress && (        <div className="breakdown-row">
          <span className="breakdown-label">Address</span>
          <span className="breakdown-value tabular" title={review.recipientAddress}>
            {review.recipientAddress.slice(0, 8)}…{review.recipientAddress.slice(-6)}
          </span>
        </div>)}
        {review.fees.length === 0 && (
          <div className="breakdown-row">
            <span className="breakdown-label">Network fee</span>
            <span className="breakdown-value">Covered by Telya</span>
          </div>
        )}
        {review.fees.map((fee, index) => (
          <div className="breakdown-row" key={`${fee.kind}:${fee.label}:${index}`}>
            <span className="breakdown-label">{fee.kind === "network" ? "Network fee (estimate)" : fee.kind === "provider" ? "Circle fee" : fee.label}</span>
            <span className="breakdown-value tabular">{fee.amount === "0" ? "Free" : displayFee(fee.amount, fee.asset)}</span>
          </div>
        ))}
      </div>}

      {!execution && !errorMessage && (
        <p className="review-note">
          Nothing moves until you approve with your {baseSource ? "Base wallet" : "passkey"}.
        </p>
      )}
      {execution?.status === "pending" && execution.arrived && (
        <div className="review-success-banner" role="status">
          <CheckCircle2 className="success-icon" />
          <div><strong>They have it</strong><p>It’s in their wallet. Base makes it permanent in about 20 minutes. You can leave this page.</p></div>
        </div>
      )}
      {execution?.status === "pending" && !execution.arrived && (
        <div className="review-progress" role="status">
          <Loader2 className="spinner" aria-hidden="true" />
          <span>{execution.message} You can leave this page. Don’t send it again.</span>
        </div>
      )}
      {execution?.status === "unverified" && (
        <div className="review-error-banner" role="alert">
          {execution.message}
        </div>
      )}
      {execution?.status === "status_unknown" && (
        <div className="review-error-banner" role="alert">
          {execution.message}
        </div>
      )}
      {execution?.status === "failed" && (
        <div className="review-error-banner" role="alert">
          {execution.message}
        </div>
      )}
      {errorMessage && <div className="review-error-banner" role="alert">{errorMessage}</div>}
      {execution?.status === "completed" && (
        <div className="review-done" role="status">
          <div>
            <strong>Delivered</strong>
            <p>The right person has the exact {displayAmount(execution.verifiedAmount)} USDC.</p>
            <a
              href={completedExplorer}
              target="_blank"
              rel="noreferrer"
              className="tx-hash-link"
            >
              See the proof <ExternalLink className="inline-check" />
            </a>
          </div>
        </div>
      )}

      <div className="review-card-actions">
        {!execution && canAuthorize && (
          <button
            type="button"
            className="cta-button primary review-submit-btn"
            onClick={() => { void confirm(); }}
            disabled={phase === "authorizing"}
          >
            {phase === "authorizing" ? (
              <><Loader2 className="btn-icon spinner" /><span>{baseSource ? "Check your wallet" : "Waiting for your passkey"}…</span></>
            ) : (
              <><Fingerprint className="btn-icon" /><span>{baseSource ? "Approve in wallet" : "Approve"}</span></>
            )}
          </button>
        )}
        {!execution && !canAuthorize && (
          <button type="button" className="cta-button primary review-submit-btn" onClick={onConnect}>
            <Fingerprint className="btn-icon" /> {baseSource ? "Connect your Base wallet" : "Connect your passkey"}
          </button>
        )}
        {(execution?.status === "completed" || (execution?.status === "pending" && execution.arrived)) && (
          <button type="button" className="cta-button primary review-submit-btn" onClick={() => openPayment(review.id)}>View receipt</button>
        )}
        {((execution?.status === "pending" && !execution.arrived) ||
          execution?.status === "unverified" ||
          execution?.status === "status_unknown") && (
          <button
            type="button"
            className="cta-button primary review-submit-btn"
            onClick={() => { void refresh(); }}
            disabled={phase === "refreshing"}
          >
            <RefreshCw className={`btn-icon ${phase === "refreshing" ? "spinner" : ""}`} />
            {phase === "refreshing" ? "Checking…" : "Check now"}
          </button>
        )}
        <button type="button" className="cancel-btn" onClick={() => { if (execution) setFolded(true); else onCancel(); }} disabled={phase === "authorizing"}>
          <X className="btn-icon" /> {execution ? "Hide" : "Cancel"}
        </button>
      </div>
    </div>
  );
}
