"use client";

import { useCallback, useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";

import { hasArrived, parsePaymentActivityDetail, parsePaymentActivityPage, type PersistedPayment } from "../../domain/payment-activity";
import { isFastReview } from "../../domain/circle-fast";
import { displayAmount } from "../../domain/pending-payment";
import { authenticatedFetch } from "../authenticated-fetch";
import { openPayment } from "./open-payment";
import { Journey } from "./journey";
import { reconcileAndReloadActivityPayment } from "./payment-activity-refresh";
import { useStatusPolling } from "./use-status-polling";

const MOVING = ["submitted", "source_confirmed", "awaiting_attestation", "destination_submitted", "destination_confirmed", "recipient_verified"];

/** Answers "where is my money?" without being asked, from stored stages only. */
export function MovingBanner({ active }: { readonly active: boolean }) {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [moving, setMoving] = useState<readonly PersistedPayment[]>([]);
  // Still checked until permanent, but a person who has the money is not news.
  const payment = moving.find((item) => !hasArrived(item)) ?? null;
  const load = useCallback(async () => {
    if (!ready || !authenticated) return;
    const response = await authenticatedFetch("/api/payments?limit=20", { cache: "no-store" }, getAccessToken);
    const page = response.ok ? parsePaymentActivityPage(await response.json()) : null;
    if (!page) return;
    // Keep steps already read, so a refresh never takes back what was proven.
    setMoving((previous) => page.payments.filter((item) => MOVING.includes(item.status))
      .map((item) => previous.find((seen) => seen.id === item.id && seen.status === item.status) ?? item));
  }, [authenticated, getAccessToken, ready]);
  // Check the payment that is moving, even when its card or tab is closed.
  const check = useCallback(async () => {
    const request = (input: string, init: RequestInit = {}) => authenticatedFetch(input, init, getAccessToken);
    for (const item of moving) {
      try {
        const now = await reconcileAndReloadActivityPayment(item, request, async () => {
          const response = await request(`/api/payments?id=${encodeURIComponent(item.id)}`, { cache: "no-store" });
          return response.ok ? parsePaymentActivityDetail(await response.json()) : null;
        });
        if (!now) continue;
        if (hasArrived(now) !== hasArrived(item) || now.status !== item.status) {
          setMoving((previous) => previous.map((seen) => seen.id === now.id ? now : seen));
          window.dispatchEvent(new Event("telya:payment-changed"));
          window.dispatchEvent(new Event("telya:wallet-linked"));
        }
      } catch { /* one payment that cannot be checked must not stop the others */ }
    }
  }, [getAccessToken, moving]);
  useEffect(() => {
    setMoving([]);
    const refresh = () => { void load().catch(() => undefined); };
    refresh();
    window.addEventListener("telya:payment-changed", refresh);
    return () => window.removeEventListener("telya:payment-changed", refresh);
  }, [load]);
  useStatusPolling(moving.length > 0, 15_000, check);
  if (!payment || !active) return null;
  return (
    <button type="button" className="moving" onClick={() => openPayment(payment.id)}>
      <strong className="tabular">{displayAmount(payment.expectedAmount)} USDC</strong>
      <Journey source={payment.route.sourceNetwork} destination={payment.route.destinationNetwork} status={payment.status} compact
        {...(hasArrived(payment) ? { text: "They have it. Becoming permanent" } : {})}
        {...(!hasArrived(payment) && payment.route.sourceNetwork === "base" && (payment.route.destinationNetwork === "base" || ["submitted", "source_confirmed", "awaiting_attestation"].includes(payment.status)) ? { note: isFastReview(payment) ? "Circle is carrying it, usually about a minute" : "Base takes about 20 minutes to make it permanent" } : {})} />
    </button>
  );
}
