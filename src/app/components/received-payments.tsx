"use client";

import { useCallback, useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { ArrowDownLeft, X } from "lucide-react";

import { parseReceived, tone, type ReceivedPayment } from "../../domain/received";
import { displayAmount } from "../../domain/pending-payment";
import { authenticatedFetch } from "../authenticated-fetch";
import { SimpleReceipt } from "./simple-receipt";
import { useStatusPolling } from "./use-status-polling";

const SEEN = "telya.received-seen";
const who = (payment: ReceivedPayment) => payment.sender ? `@${payment.sender}` : "Someone";
const proof = (payment: ReceivedPayment) => payment.network === "stellar"
  ? `https://stellar.expert/explorer/testnet/tx/${payment.transactionHash}` : `https://sepolia.basescan.org/tx/${payment.transactionHash}`;

/** Money other people sent here, shown only after it was verified on-chain. */
export function useReceived(active: boolean): readonly ReceivedPayment[] {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [received, setReceived] = useState<readonly ReceivedPayment[]>([]);
  const load = useCallback(async () => {
    if (!ready || !authenticated) return;
    const response = await authenticatedFetch("/api/payments?received=1", { cache: "no-store" }, getAccessToken);
    const list = response.ok ? parseReceived(await response.json()) : null;
    if (list) setReceived(list);
  }, [authenticated, getAccessToken, ready]);
  useEffect(() => { setReceived([]); void load().catch(() => undefined); }, [load]);
  useStatusPolling(active && ready && authenticated, 30_000, async () => { await load().catch(() => undefined); });
  return received;
}

/** One line on the home screen for the newest payment the person has not seen. */
export function ReceivedStrip() {
  const latest = useReceived(true)[0] ?? null;
  const [seen, setSeen] = useState<string | null>("");
  useEffect(() => { try { setSeen(window.localStorage.getItem(SEEN)); } catch { setSeen(null); } }, []);
  const id = latest?.id;
  useEffect(() => { if (id && id !== seen && seen !== "") window.dispatchEvent(new Event("telya:wallet-linked")); }, [id, seen]);
  // Good news, shown long enough to read, then out of the way. It stays in Activity.
  useEffect(() => {
    if (!id || seen === "" || seen === id) return;
    const timer = setTimeout(() => {
      setSeen(id);
      try { window.localStorage.setItem(SEEN, id); } catch { /* shown again next time */ }
    }, 10_000);
    return () => clearTimeout(timer);
  }, [id, seen]);
  if (!latest || seen === "" || seen === latest.id) return null;
  return (
    <div className="waiting-strip got" role="status">
      <ArrowDownLeft aria-hidden="true" />
      <span><strong>{who(latest)}</strong> sent you <strong>{displayAmount(latest.amount)} USDC</strong></span>
      <a href={proof(latest)} target="_blank" rel="noreferrer">Proof</a>
      <button type="button" className="icon-button" aria-label="Got it" onClick={() => {
        setSeen(latest.id);
        try { window.localStorage.setItem(SEEN, latest.id); } catch { /* shown again next time */ }
      }}><X aria-hidden="true" /></button>
    </div>
  );
}

export function ReceivedList({ active, alone = false }: { readonly active: boolean; readonly alone?: boolean }) {
  const received = useReceived(active);
  const [open, setOpen] = useState<ReceivedPayment | null>(null);
  if (received.length === 0) return alone ? <p className="received-none">Nobody has paid you yet. Share your username and be shameless.</p> : null;
  return (
    <section className="received" aria-label="Money you received">
      <h3>Received</h3>
      <ul>{received.map((payment) => (
        <li key={payment.id}>
          <span className="avatar" data-tone={tone(`@${payment.sender ?? "?"}`)} aria-hidden="true">{(payment.sender ?? "?").slice(0, 1).toUpperCase()}</span>
          <span><strong>{who(payment)}</strong><small>On {payment.network === "stellar" ? "Stellar" : "Base"}{payment.at ? `, ${new Date(payment.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""}</small></span>
          <b className="tabular">+{displayAmount(payment.amount)} USDC</b>
          <button type="button" onClick={() => setOpen(payment)}>Receipt</button>
        </li>))}</ul>
      {open && <SimpleReceipt onClose={() => setOpen(null)} view={{ amount: displayAmount(open.amount), who: `from ${who(open)}`, headline: "Received", at: open.at, hash: open.transactionHash, proofUrl: proof(open),
        rows: [["From", who(open)], ["How", open.network === "stellar" ? "On Stellar" : "On Base"], ["Reference", open.id.slice(0, 8)]], steps: [`Sent by ${who(open)}`, "Permanent on the network", "The right person and exact amount were checked"] }} />}
    </section>
  );
}
