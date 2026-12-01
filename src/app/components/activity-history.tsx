"use client";

import { useState } from "react";
import { displayAmount } from "../../domain/pending-payment";
import { tone } from "../../domain/received";
import { payeeName, type PersistedPayment } from "../../domain/payment-activity";
import {
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Search,
  XCircle,
} from "lucide-react";

interface ActivityHistoryProps {
  readonly payments: readonly PersistedPayment[];
  readonly activePaymentId?: string | null;
  readonly onSelectPayment: (payment: PersistedPayment) => void;
  readonly onOpenTimeline: (payment: PersistedPayment) => void;
}

export function ActivityHistory({
  payments,
  activePaymentId,
  onSelectPayment,
  onOpenTimeline,
}: ActivityHistoryProps) {
  const [filter, setFilter] = useState<"all" | "completed" | "awaiting_confirmation" | "in_progress" | "failed">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredPayments = payments.filter((payment) => {
    // Filter by status category
    if (filter === "completed" && payment.status !== "completed") return false;
    if (filter === "awaiting_confirmation" && payment.status !== "awaiting_confirmation") return false;
    if (
      filter === "in_progress" &&
      (payment.status === "completed" || payment.status === "failed" || payment.status === "awaiting_confirmation")
    ) {
      return false;
    }
    if (filter === "failed" && payment.status !== "failed") return false;

    // Filter by search query (handle, amount, or id)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchRecipient = payeeName(payment).toLowerCase().includes(q) || payment.recipientAddress.toLowerCase().includes(q);
      const matchAmount = payment.expectedAmount.includes(q);
      const matchId = payment.id.toLowerCase().includes(q);
      return matchRecipient || matchAmount || matchId;
    }

    return true;
  });

  return (
    <div className="activity-history-container" role="region" aria-label="Transaction Activity">
      {/* Activity Controls */}
      <div className="activity-controls">
        <div className="search-bar-box">
          <Search className="search-icon" />
          <input
            type="text"
            className="activity-search-input"
            placeholder="Search a name or amount"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="filter-chips">
          <button
            type="button"
            className={`filter-chip ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            All ({payments.length})
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === "completed" ? "active" : ""}`}
            onClick={() => setFilter("completed")}
          >
            Delivered
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === "awaiting_confirmation" ? "active" : ""}`}
            onClick={() => setFilter("awaiting_confirmation")}
          >
            To approve
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === "in_progress" ? "active" : ""}`}
            onClick={() => setFilter("in_progress")}
          >
            Moving
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === "failed" ? "active" : ""}`}
            onClick={() => setFilter("failed")}
          >
            Failed
          </button>
        </div>
      </div>

      {/* Payment List */}
      <div className="activity-list">
        {filteredPayments.length === 0 ? (
          <div className="activity-empty-state">
            <History className="empty-icon" />
            <p className="empty-title">No payments yet</p>
            <p className="empty-sub">
              {payments.length === 0
                ? "Every payment you make will be listed here."
                : "No transactions match your current search or filter."}
            </p>
          </div>
        ) : (
          filteredPayments.map((payment) => {
            const isCompleted = payment.status === "completed";
            const isFailed = payment.status === "failed";
            const isAwaitingConfirmation = payment.status === "awaiting_confirmation";
            // Nothing was sent, so nothing is moving.
            const isUnsent = payment.status === "authorized" && !payment.sourceTransaction && !payment.destinationTransaction;
            const isInProgress = !isCompleted && !isFailed && !isAwaitingConfirmation && !isUnsent;
            const isSelected = payment.id === activePaymentId;

            const routeLabel =
              payment.route.id === "stellar_to_stellar"
                ? "On Stellar"
                : payment.route.id === "base_to_stellar_cctp"
                  ? "Base to Stellar"
                  : payment.route.id === "stellar_to_base_cctp"
                    ? "Stellar to Base"
                    : "On Base";

            return (
              <div
                key={payment.id}
                className={`activity-card ${isSelected ? "selected" : ""} ${payment.status}`}
                onClick={() => onSelectPayment(payment)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") onSelectPayment(payment);
                }}
              >
                {/* Left: Avatar & Info */}
                <div className="activity-card-left">
                  <div className={`activity-avatar ${isInProgress ? "pulsing" : ""}`} data-tone={tone(payeeName(payment))}>
                    <span>
                      {payeeName(payment).replace(/^@|^0x/, "").slice(0, 1).toUpperCase()}
                    </span>
                  </div>

                  <div className="activity-meta">
                    <div className="recipient-row">
                      <strong className="recipient-handle">
                        {payeeName(payment)}
                      </strong>
                      <span className="route-tag">{payment.byAgent ? "By agent" : routeLabel}</span>
                    </div>
                    <span className="activity-date">
                      {new Date(payment.createdAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>

                {/* Right: Amount & Status */}
                <div className="activity-card-right">
                  <div className="activity-amount-box">
                    <span className="activity-amount tabular">
                      {displayAmount(payment.expectedAmount)} {payment.asset}
                    </span>
                  </div>

                  <div className="activity-status-row">
                    {isCompleted ? (
                      <span className="status-badge completed">
                        <CheckCircle2 className="status-mini-icon" /> Delivered
                      </span>
                    ) : isFailed ? (
                      <span className="status-badge failed">
                        <XCircle className="status-mini-icon" /> Failed
                      </span>
                    ) : isUnsent || (isAwaitingConfirmation && payment.byAgent) ? (
                      <span className="status-badge awaiting-confirmation">Not sent</span>
                    ) : isAwaitingConfirmation ? (
                      <span className="status-badge awaiting-confirmation">
                        <Clock className="status-mini-icon" /> To approve
                      </span>
                    ) : (
                      <span className="status-badge in-progress">
                        <Loader2 className="status-mini-icon spinner" /> Moving
                      </span>
                    )}

                    {isInProgress && (
                      <button
                        type="button"
                        className="track-live-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenTimeline(payment);
                        }}
                      >
                        Track
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
