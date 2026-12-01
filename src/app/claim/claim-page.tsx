"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { Keypair, StrKey } from "@stellar/stellar-sdk";

import { parseClaimHash } from "../../demo/claim-link";
import { explorerTx, readUsdc, sendFromThrowaway } from "../../demo/throwaway";
import { displayAmount } from "../../domain/pending-payment";
import { parseAccountSummary, type AccountSummary } from "../account-summary";
import { authenticatedFetch } from "../authenticated-fetch";
import { connectFreighter } from "../components/freighter";
import { Delivered } from "../components/delivered";
import { Logo } from "../components/logo";
import { StellarLogo, UsdcLogo } from "../components/token-logos";
import { goToSignIn } from "../sign-in";

export const CLAIM_KEY = "telya.claim";

export function ClaimPage({ signInConfigured }: { readonly signInConfigured: boolean }) {
  return signInConfigured ? <WithAccount /> : <Claim account={null} ready />;
}

function WithAccount() {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const [known, setKnown] = useState(false);
  useEffect(() => {
    let active = true;
    if (!ready) return;
    if (!authenticated) { setKnown(true); return; }
    void authenticatedFetch("/api/account", { cache: "no-store" }, getAccessToken).then(async (response) => {
      const value = response.ok ? parseAccountSummary(await response.json()) : null;
      if (active) setAccount(value);
    }).catch(() => undefined).finally(() => { if (active) setKnown(true); });
    return () => { active = false; };
  }, [authenticated, getAccessToken, ready]);
  return <Claim account={account} ready={known} />;
}

/** Opening this page moves nothing. The person chooses where the money goes, and only then is it sent. */
function Claim({ account, ready }: { readonly account: AccountSummary | null; readonly ready: boolean }) {
  const [gift, setGift] = useState<{ secret: string; from: string } | null | undefined>(undefined);
  const [held, setHeld] = useState<string | null | undefined>(undefined);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState<{ hash: string; amount: string; where: string } | null>(null);

  useEffect(() => {
    let found = parseClaimHash(window.location.hash);
    try {
      if (found) window.sessionStorage.setItem(CLAIM_KEY, window.location.hash);
      else found = parseClaimHash(window.sessionStorage.getItem(CLAIM_KEY) ?? "");
    } catch { /* the link still works while this page is open */ }
    // The key leaves the address bar so it isn't shared by accident.
    if (window.location.hash) window.history.replaceState(null, "", "/claim");
    setGift(found);
    if (!found) return;
    let active = true;
    void readUsdc(Keypair.fromSecret(found.secret).publicKey()).then((value) => { if (active) setHeld(value); }).catch(() => { if (active) setProblem("I can’t reach Stellar just now. Please refresh."); });
    return () => { active = false; };
  }, []);

  async function claim(to: string, where: string) {
    if (!gift || !held || busy) return;
    setBusy(where);
    setProblem("");
    try {
      const sent = await sendFromThrowaway(Keypair.fromSecret(gift.secret), to, held);
      try { window.sessionStorage.removeItem(CLAIM_KEY); } catch { /* it is empty now */ }
      setDone({ hash: sent.hash, amount: sent.amount, where });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "That didn’t work. The money is still here.");
    } finally {
      setBusy("");
    }
  }

  const waiting = Number(held ?? 0) > 0;
  const typed = address.trim();
  const valid = StrKey.isValidContract(typed) || StrKey.isValidEd25519PublicKey(typed);
  return (
    <main className="gate claim">
      <Link href="/" aria-label="Telya home"><Logo /></Link>
      <div className="gate-card">
        {done ? <>
          <Delivered name={done.where} />
          <h1>{displayAmount(done.amount)} USDC is yours</h1>
          <p>It’s in {done.where}, final on Stellar.</p>
          <a className="button quiet wide" href={explorerTx(done.hash)} target="_blank" rel="noreferrer">See the proof<ArrowUpRight aria-hidden="true" /></a>
          <Link className="button wide" href="/app">Open Telya</Link>
        </> : gift === null ? <><h1>This link isn’t complete</h1><p>Ask the person who sent it to share it again. Copy the whole link.</p><Link className="button wide" href="/app">Open Telya</Link></>
        : gift === undefined || (held === undefined && !problem) ? <><h1>One moment</h1><p role="status">Opening your money…</p></>
        : !waiting ? <><h1>{problem ? "Can’t check it yet" : "Nothing left to claim"}</h1><p>{problem || "It was already claimed, or the sender took it back."}</p><Link className="button wide" href="/app">Open Telya</Link></>
        : <>
          <p className="claim-from">{gift.from ? `@${gift.from.replace(/^@/, "")} sent you` : "Someone sent you"}</p>
          <p className="claim-amount"><UsdcLogo />{displayAmount(held!)} <span>USDC</span></p>
          {account?.stellarAddress
            ? <button type="button" className="button wide" disabled={busy !== ""} onClick={() => { void claim(account.stellarAddress!, account.username ? `@${account.username}` : "your account"); }}>{busy ? <><Loader2 className="spinner" aria-hidden="true" />Claiming…</> : `Claim to ${account.username ? `@${account.username}` : "my account"}`}</button>
            : <button type="button" className="button wide" disabled={!ready || busy !== ""} onClick={() => goToSignIn()}>Create my account and claim</button>}
          <button type="button" className="button quiet wide" disabled={busy !== ""} onClick={() => { void connectFreighter().then((found) => claim(found, "your Freighter wallet")).catch((error: unknown) => setProblem(error instanceof Error ? error.message : "Freighter didn’t connect.")); }}><StellarLogo />Claim to Freighter</button>
          <details><summary>Claim to any Stellar address</summary>
            <input value={address} placeholder="G… or C…" aria-label="Stellar address" onChange={(event) => setAddress(event.target.value)} />
            <button type="button" className="button wide" disabled={!valid || busy !== ""} onClick={() => { void claim(typed, `${typed.slice(0, 4)}…${typed.slice(-4)}`); }}>Claim here</button></details>
          <p className="card-note">Testnet dollars. Whoever has the link can claim it, so do it soon.</p>
          {problem && <p className="problem" role="alert">{problem}</p>}
        </>}
      </div>
    </main>
  );
}
