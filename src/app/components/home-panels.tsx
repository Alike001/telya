"use client";

import { useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { ArrowDownLeft, ArrowUpRight, Bot, Plus } from "lucide-react";

import { hasArrived, parsePaymentActivityPage, payeeName, type PersistedPayment } from "../../domain/payment-activity";
import { displayAmount } from "../../domain/pending-payment";
import { parseReceived, parseSummary, tone, type PaymentSummary } from "../../domain/received";
import { authenticatedFetch } from "../authenticated-fetch";
import { openPayment } from "./open-payment";
import { prefillPayment } from "./prefill-payment";

/** People from real payments, either direction, so a first payment is remembered without saving anyone. */
async function recentPeople(request: (path: string) => Promise<Response>): Promise<string[]> {
  const [sent, got] = await Promise.all([request("/api/payments?limit=50"), request("/api/payments?received=1")]);
  const page = sent.ok ? parsePaymentActivityPage(await sent.json()) : null;
  const received = got.ok ? parseReceived(await got.json()) : null;
  return [
    ...(received ?? []).flatMap((payment) => payment.sender ? [payment.sender] : []),
    ...(page?.payments ?? []).flatMap((payment) => payment.status === "completed" && !payment.toSelf && payment.recipientUsername ? [payment.recipientUsername] : []),
  ];
}

/** Usernames this person saved, then people they have really paid or been paid by. */
export function usePeople(): readonly string[] {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [names, setNames] = useState<readonly string[]>([]);
  useEffect(() => {
    let active = true;
    const load = () => {
      if (!ready || !authenticated) { setNames([]); return; }
      void (async () => {
        const response = await authenticatedFetch("/api/contacts", { cache: "no-store" }, getAccessToken);
        const list = response.ok ? (await response.json() as { contacts?: unknown }).contacts : null;
        const saved = Array.isArray(list) ? list.flatMap((item: { username?: unknown }) => typeof item?.username === "string" ? [item.username] : []) : [];
        if (active && saved.length) setNames((before) => [...new Set([...saved, ...before])]);
        const recent = await recentPeople((path) => authenticatedFetch(path, { cache: "no-store" }, getAccessToken)).catch(() => []);
        if (active) setNames([...new Set([...saved, ...recent])]);
      })().catch(() => undefined);
    };
    load();
    window.addEventListener("telya:people-changed", load);
    window.addEventListener("telya:payment-changed", load);
    return () => { active = false; window.removeEventListener("telya:payment-changed", load); window.removeEventListener("telya:people-changed", load); };
  }, [authenticated, getAccessToken, ready]);
  return names;
}

const SHOWN = 7;

/** Tapping a person starts the sentence; it never sends. */
export function PayPeople({ names }: { readonly names: readonly string[] }) {
  return (
    <section className="home-people" aria-label="Pay someone">
      <header><h2>Who are you paying?</h2>{names.length > 0 && <a href="#contacts">{names.length > SHOWN ? `All ${names.length}` : "People"}</a>}</header>
      <div>
        {names.slice(0, SHOWN).map((name) => (
          <button key={name} type="button" title={`@${name}`} onClick={() => prefillPayment(`Send 1 USDC to @${name}`)}>
            <span className="avatar" data-tone={tone(`@${name}`)} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>{name}</button>))}
        <button type="button" onClick={() => prefillPayment("Send 1 USDC to @")}>
          <span className="avatar new" aria-hidden="true"><Plus /></span>New</button>
      </div>
    </section>
  );
}

export function usePaymentSummary(period: "week" | "month", active = true): PaymentSummary | null {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  useEffect(() => {
    let current = true;
    setSummary(null);
    const load = () => {
      if (!ready || !authenticated || !active) return;
      void (async () => {
        const response = await authenticatedFetch(`/api/payments?summary=${period}`, { cache: "no-store" }, getAccessToken);
        const found = response.ok ? parseSummary(await response.json()) : null;
        if (current) setSummary(found);
      })().catch(() => undefined);
    };
    load();
    window.addEventListener("telya:payment-changed", load);
    return () => { current = false; window.removeEventListener("telya:payment-changed", load); };
  }, [active, authenticated, getAccessToken, period, ready]);
  return summary;
}

export function MoneyInOut({ active = true, hidden = false }: { readonly active?: boolean; readonly hidden?: boolean }) {
  const [period, setPeriod] = useState<"week" | "month">("week");
  const summary = usePaymentSummary(period, active);
  const show = (value: string | undefined) => hidden ? "* * * *" : value === undefined ? "…" : displayAmount(value);
  return (
    <section className="in-out" aria-label="Money in and out">
      <div className="in-out-pick" role="group" aria-label="Period">
        {(["week", "month"] as const).map((item) => <button key={item} type="button" aria-pressed={period === item} onClick={() => setPeriod(item)}>{item === "week" ? "7 days" : "30 days"}</button>)}
      </div>
      <p className="in"><ArrowDownLeft aria-hidden="true" /><span>In</span><strong className="tabular">{show(summary?.received)}</strong></p>
      <p className="out"><ArrowUpRight aria-hidden="true" /><span>Out</span><strong className="tabular">{show(summary?.sent)}</strong></p>
    </section>
  );
}

const state = (payment: PersistedPayment) => payment.status === "completed" ? "Delivered" : payment.status === "failed" ? "Stopped"
  : hasArrived(payment) ? "They have it" : payment.sourceTransaction || payment.destinationTransaction ? "Moving"
  : payment.byAgent ? "Not paid" : payment.status === "awaiting_confirmation" ? "Not approved" : "Not finished";

/** The latest real payments, so home is a place, not an empty prompt. */
export function HomeFeed({ hidden }: { readonly hidden: boolean }) {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [payments, setPayments] = useState<readonly PersistedPayment[] | null>(null);
  useEffect(() => {
    let active = true;
    const load = () => {
      if (!ready || !authenticated) return;
      void (async () => {
        const response = await authenticatedFetch("/api/payments?limit=20", { cache: "no-store" }, getAccessToken);
        const page = response.ok ? parsePaymentActivityPage(await response.json()) : null;
        // Unfinished reviews are not history.
        if (active && page) setPayments(page.payments.filter((payment) => payment.sourceTransaction || payment.destinationTransaction).slice(0, 3));
      })().catch(() => undefined);
    };
    load();
    window.addEventListener("telya:payment-changed", load);
    return () => { active = false; window.removeEventListener("telya:payment-changed", load); };
  }, [authenticated, getAccessToken, ready]);
  return (
    <section className="home-feed" aria-label="Latest payments">
      <header><h2>Lately</h2><a href="#activity">See all</a></header>
      {payments?.length === 0 && <p>Nothing yet. Your first payment will look lonely here.</p>}
      <ul>{payments?.map((payment) => (
        <li key={payment.id}><button type="button" onClick={() => openPayment(payment.id)}>
          <span className="avatar" data-tone={tone(payeeName(payment))} aria-hidden="true">{payment.byAgent ? <Bot /> : payeeName(payment).replace(/^@|^0x/, "").slice(0, 1).toUpperCase()}</span>
          <span><strong>{payeeName(payment)}</strong><small>{payment.byAgent ? "By your agent. " : ""}{state(payment)}</small></span>
          <b className="tabular">{hidden ? "* * * *" : `−${displayAmount(payment.expectedAmount)}`}</b></button></li>))}</ul>
    </section>
  );
}
