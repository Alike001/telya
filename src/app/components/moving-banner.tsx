"use client";

import { useCallback, useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";

import { parsePaymentActivityPage, type PersistedPayment } from "../../domain/payment-activity";
import { displayAmount } from "../../domain/pending-payment";
import { authenticatedFetch } from "../authenticated-fetch";
import { Journey } from "./journey";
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
  useEffect(() => {
    setPayment(null);
    const refresh = () => { void load().catch(() => undefined); };
    if (active) refresh();
    window.addEventListener("telya:payment-changed", refresh);
    return () => window.removeEventListener("telya:payment-changed", refresh);
  }, [active, load]);
  useStatusPolling(active && payment !== null, 12_000, load);
  if (!payment) return null;
  return (
    <a className="moving" href="#activity">
      <strong className="tabular">{displayAmount(payment.expectedAmount)} USDC</strong>
      <Journey source={payment.route.sourceNetwork} destination={payment.route.destinationNetwork} status={payment.status} compact />
    </a>
  );
}
