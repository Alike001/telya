"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { StrKey } from "@stellar/stellar-sdk";

import { explorerTx } from "../../demo/throwaway";
import { findUsername } from "../../demo/demo-store";
import { displayAmount } from "../../domain/pending-payment";
import { payRequestDraft, readPayRequest, type PayRequest } from "../../domain/pay-request";
import { Delivered } from "../components/delivered";
import { fundFromFreighter } from "../components/freighter";
import { Logo } from "../components/logo";
import { NetworkLogo, StellarLogo, UsdcLogo } from "../components/token-logos";
import { DRAFT_KEY } from "../sign-in";

/** Opening this page moves nothing. It only carries the details to a place where they are reviewed and approved. */
export function PayPage() {
  const [request, setRequest] = useState<PayRequest | null | undefined>(undefined);
  const [address, setAddress] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    const found = readPayRequest(new URLSearchParams(window.location.search));
    setRequest(found);
    if (!found) return;
    if (/^0x/.test(found.to)) { setAddress(null); return; }
    if (found.to.length === 56) { setAddress(StrKey.isValidContract(found.to) || StrKey.isValidEd25519PublicKey(found.to) ? found.to : null); return; }
    void findUsername(found.to).then(setAddress).catch((error: unknown) => { setProblem(error instanceof Error ? error.message : "I can’t check that username just now."); });
  }, []);
  function open() {
    if (!request) return;
    try { window.sessionStorage.setItem(DRAFT_KEY, payRequestDraft(request)); } catch { setProblem("This browser blocked the draft. Type it in Telya instead."); return; }
    window.location.assign("/app");
  }
  const name = request ? request.to.length > 30 ? `${request.to.slice(0, 6)}…${request.to.slice(-4)}` : `@${request.to}` : "";
  const stellarOnly = request && request.from !== "base" && request.on !== "base";
  return (
    <main className="gate claim">
      <Link href="/" aria-label="Telya home"><Logo /></Link>
      <div className="gate-card">
        {request === undefined ? <h1>One moment</h1> : request === null ? <><h1>This request isn’t complete</h1><p>Ask for the link again and copy all of it.</p><Link className="button wide" href="/app">Open Telya</Link></>
        : done ? <><Delivered name={name} /><h1>Paid</h1><p>{name} received {displayAmount(request.amount)} USDC on Stellar.</p><a className="button wide" href={explorerTx(done)} target="_blank" rel="noreferrer">See the proof<ArrowUpRight aria-hidden="true" /></a></>
        : <>
          <p className="claim-from">Pay {name}</p>
          <p className="claim-amount"><UsdcLogo />{displayAmount(request.amount)} <span>USDC</span></p>
          {(request.from || request.on) && <p className="card-note">{request.from && <><NetworkLogo network={request.from} />From {request.from === "base" ? "Base" : "Stellar"} </>}{request.on && <><NetworkLogo network={request.on} />On {request.on === "base" ? "Base" : "Stellar"}</>}</p>}
          <button type="button" className="button wide" disabled={busy} onClick={open}>Review in Telya</button>
          {stellarOnly && address && <button type="button" className="button quiet wide" disabled={busy} onClick={() => {
            setBusy(true); setProblem("");
            void fundFromFreighter(address, request.amount).then(setDone).catch((error: unknown) => setProblem(error instanceof Error ? error.message : "Freighter didn’t finish. Check it before trying again.")).finally(() => setBusy(false));
          }}>{busy ? <Loader2 className="spinner" aria-hidden="true" /> : <StellarLogo />}Pay with Freighter</button>}
          {stellarOnly && address === null && <p className="problem" role="alert">{name} can’t be paid on Stellar yet.</p>}
          <p className="card-note">Check the name with the person who sent this. You’ll review and approve before anything moves. No account? Review opens a free demo wallet.</p>
          {problem && <p className="problem" role="alert">{problem}</p>}
        </>}
      </div>
    </main>
  );
}
