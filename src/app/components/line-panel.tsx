"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";

import { parsePaymentActivityPage, type PersistedPayment } from "../../domain/payment-activity";
import { displayAmount } from "../../domain/pending-payment";
import { authenticatedFetch } from "../authenticated-fetch";
import { Journey } from "./journey";
import { useStatusPolling } from "./use-status-polling";

const MOVING = ["submitted", "source_confirmed", "awaiting_attestation", "destination_submitted", "destination_confirmed", "recipient_verified"];
const STATE: Record<string, string> = { completed: "Delivered", failed: "Failed", awaiting_confirmation: "Waiting for you", authorized: "Approved" };
const short = (address: string) => `${address.slice(0, 5)}…${address.slice(-4)}`;

/** Where the money is right now, read only from stored payments. */
export function LinePanel({ active, username, stellarAddress, baseAddress, onReceive, onLinkBase, linking, linkProblem }: {
  readonly active: boolean;
  readonly username: string | null;
  readonly stellarAddress: string | null;
  readonly baseAddress: string | null;
  readonly onReceive: () => void;
  readonly onLinkBase: () => void;
  readonly linking: boolean;
  readonly linkProblem: string;
}) {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [payments, setPayments] = useState<readonly PersistedPayment[] | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    if (!ready || !authenticated) return;
    const response = await authenticatedFetch("/api/payments?limit=6", { cache: "no-store" }, getAccessToken);
    const page = response.ok ? parsePaymentActivityPage(await response.json()) : null;
    if (page && alive.current) setPayments(page.payments);
  }, [authenticated, getAccessToken, ready]);

  useEffect(() => {
    setPayments(null);
    const refresh = () => { void load().catch(() => undefined); };
    if (active) refresh();
    window.addEventListener("telya:payment-changed", refresh);
    return () => window.removeEventListener("telya:payment-changed", refresh);
  }, [active, load]);

  const current = payments?.find((payment) => MOVING.includes(payment.status)) ?? payments?.find((payment) => payment.status === "completed");
  useStatusPolling(active && Boolean(payments?.some((payment) => MOVING.includes(payment.status))), 12_000, load);
  if (!ready || !authenticated) {
    return (
      <aside className="panel" aria-label="How a payment travels">
        <h2>Every payment has a line</h2>
        <p className="panel-note">Example. Not a live payment.</p>
        <Journey source="base" destination="stellar" status="source_confirmed" />
      </aside>
    );
  }
  return (
    <aside className="panel" aria-label="Where your money is">
      <h2>{current && MOVING.includes(current.status) ? "On the way" : "Last delivery"}</h2>
      {current ? (
        <a className="panel-now" href="#activity">
          <strong className="tabular">{displayAmount(current.expectedAmount)} USDC</strong>
          <span>to {short(current.recipientAddress)}</span>
          <Journey source={current.route.sourceNetwork} destination={current.route.destinationNetwork} status={current.status} />
        </a>
      ) : <p className="panel-note">{payments === null ? "Looking…" : "Your first payment will be drawn here, stop by stop."}</p>}
      {payments && payments.length > 0 && <>
        <h3>Recent</h3>
        <ul className="panel-recent">
          {payments.slice(0, 4).map((payment) => (
            <li key={payment.id}><a href="#activity">
              <span className="line-dot" data-line={payment.route.sourceNetwork} aria-hidden="true" />
              <strong className="tabular">{displayAmount(payment.expectedAmount)}</strong><span>{short(payment.recipientAddress)}</span>
              <em className={payment.status}>{STATE[payment.status] ?? "Moving"}</em></a></li>
          ))}
        </ul>
      </>}
      <h3>Your lines</h3>
      <dl className="panel-lines">
        <div><dt><span className="line-dot" data-line="stellar" aria-hidden="true" />Stellar</dt>
          <dd>{stellarAddress ? <button type="button" className="text-link" onClick={onReceive}>{username ? `@${username}` : short(stellarAddress)}</button> : <a className="text-link" href="/onboarding">Set up</a>}</dd></div>
        <div><dt><span className="line-dot" data-line="base" aria-hidden="true" />Base</dt>
          <dd>{baseAddress ? short(baseAddress) : <button type="button" className="text-link" disabled={linking} onClick={onLinkBase}>{linking ? "Linking…" : "Link a wallet"}</button>}</dd></div>
      </dl>
      {linkProblem && <p className="problem" role="alert">{linkProblem}</p>}
    </aside>
  );
}
