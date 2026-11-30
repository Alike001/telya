"use client";

import { useCallback, useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";

import { parsePaymentActivityDetail, parsePaymentActivityPage, type PersistedPayment } from "../../domain/payment-activity";
import { displayAmount } from "../../domain/pending-payment";
import { authenticatedFetch } from "../authenticated-fetch";
import { Journey } from "./journey";
import { reconcileAndReloadActivityPayment } from "./payment-activity-refresh";
import { useStatusPolling } from "./use-status-polling";

const MOVING = ["submitted", "source_confirmed", "awaiting_attestation", "destination_submitted", "destination_confirmed", "recipient_verified"];

/** Answers "where is my money?" without being asked, from stored stages only. */
export function MovingBanner({ active }: { readonly active: boolean }) {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [payment, setPayment] = useState<PersistedPayment | null>(null);
  const load = useCallback(async () => {
    if (!ready || !authenticated) return;
    const response = await authenticatedFetch("/api/payments?limit=6", { cache: "no-store" }, getAccessToken);
    const page = response.ok ? parsePaymentActivityPage(await response.json()) : null;
    if (page) setPayment(page.payments.find((item) => MOVING.includes(item.status)) ?? null);
  }, [authenticated, getAccessToken, ready]);
  // Check the payment that is moving, even when its card or tab is closed.
  const check = useCallback(async () => {
    if (!payment) return;
    const request = (input: string, init: RequestInit = {}) => authenticatedFetch(input, init, getAccessToken);
    const now = await reconcileAndReloadActivityPayment(payment, request, async () => {
      const response = await request(`/api/payments?id=${encodeURIComponent(payment.id)}`, { cache: "no-store" });
      return response.ok ? parsePaymentActivityDetail(await response.json()) : null;
    });
    if (!now) return;
    if (now.status === payment.status) return;
    window.dispatchEvent(new Event("telya:payment-changed"));
    if (now.status === "completed") window.dispatchEvent(new Event("telya:wallet-linked"));
  }, [getAccessToken, payment]);
  useEffect(() => {
    setPayment(null);
    const refresh = () => { void load().catch(() => undefined); };
    refresh();
    window.addEventListener("telya:payment-changed", refresh);
    return () => window.removeEventListener("telya:payment-changed", refresh);
  }, [load]);
  useStatusPolling(payment !== null, 15_000, check);
  if (!payment || !active) return null;
  return (
    <a className="moving" href="#activity">
      <strong className="tabular">{displayAmount(payment.expectedAmount)} USDC</strong>
      <Journey source={payment.route.sourceNetwork} destination={payment.route.destinationNetwork} status={payment.status} compact
        {...(payment.route.sourceNetwork === "base" && (payment.route.destinationNetwork === "base" || ["submitted", "source_confirmed", "awaiting_attestation"].includes(payment.status)) ? { note: "Base takes about 20 minutes to make it permanent" } : {})} />
    </a>
  );
}
