"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLoginWithEmail, useLoginWithOAuth, usePrivy } from "@privy-io/react-auth";

import { parseAccountSummary } from "../account-summary";
import { authenticatedFetch } from "../authenticated-fetch";
import { StellarLogo } from "../components/token-logos";
import { Logo } from "../components/logo";
import { safeNext } from "../sign-in";

export function SignInPage() {
  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) {
    return <main className="gate"><div className="gate-card"><h1>Sign-in is unavailable</h1><p>Nothing can be sent until it is configured.</p><Link className="button" href="/">Back to Telya</Link></div></main>;
  }
  return <SignInForm />;
}

function SignInForm() {
  const { ready, authenticated, login, getAccessToken } = usePrivy();
  const { sendCode, loginWithCode } = useLoginWithEmail();
  const { initOAuth } = useLoginWithOAuth();
  const [methods, setMethods] = useState({ google: false, wallet: false });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth-methods").then(async (response) => {
      const value = await response.json() as { google?: unknown; wallet?: unknown };
      if (active) setMethods({ google: value.google === true, wallet: value.wallet === true });
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!ready || !authenticated) return;
    let active = true;
    const next = safeNext(new URLSearchParams(window.location.search).get("next"));
    void (async () => {
      try {
        const response = await authenticatedFetch("/api/account", { cache: "no-store" }, getAccessToken);
        const account = response.ok ? parseAccountSummary(await response.json()) : null;
        if (active) window.location.replace(account && !account.stellarAddress ? "/onboarding" : next);
      } catch {
        if (active) window.location.replace(next);
      }
    })();
    return () => { active = false; };
  }, [authenticated, getAccessToken, ready]);

  useEffect(() => { if (step === "code") codeRef.current?.focus(); }, [step]);

  async function send() {
    setBusy(true);
    setProblem("");
    try {
      await sendCode({ email: email.trim() });
      setCode("");
      setStep("code");
    } catch {
      setProblem("We couldn’t send a code to that address. Check it and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    setBusy(true);
    setProblem("");
    try {
      await loginWithCode({ code: value });
    } catch {
      setProblem("That code didn’t work. Check it, or ask for a new one.");
      setCode("");
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="gate">
      <Link href="/" aria-label="Telya home"><Logo /></Link>
      <div className="gate-card">
        {ready && authenticated ? <><h1>You’re in</h1><p role="status">Opening Telya…</p></> : step === "email" ? (
          <>
            <span className="gate-mark"><StellarLogo /></span>
            <h1>Your Stellar account</h1>
            <p>New or returning, it’s one step. Your fingerprint, face or PIN becomes the key.</p>
            {methods.google && <button type="button" className="button quiet wide" disabled={!ready || busy}
              onClick={() => { void initOAuth({ provider: "google" }).catch(() => setProblem("Google sign-in didn’t open. Try email instead.")); }}>Continue with Google</button>}
            <form onSubmit={(event) => { event.preventDefault(); void send(); }}>
              <label htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" inputMode="email" required autoFocus value={email}
                onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
              <button type="submit" className="button wide" disabled={!ready || busy}>{busy ? "Sending code…" : "Email me a code"}</button>
            </form>
            <Link className="text-link" href="/app">Try the demo wallet first</Link>
            {methods.wallet && <details className="other-ways"><summary>I signed up with an EVM wallet</summary><button type="button" className="text-link" disabled={!ready} onClick={() => login({ loginMethods: ["wallet"] })}>Continue with it</button></details>}
          </>
        ) : (
          <>
            <h1>Check your email</h1>
            <p>We sent a six-digit code to <strong>{email.trim()}</strong>.</p>
            <form onSubmit={(event) => { event.preventDefault(); void verify(code); }}>
              <label htmlFor="code">Code</label>
              <input ref={codeRef} id="code" className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} disabled={busy}
                onChange={(event) => {
                  const value = event.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(value);
                  if (value.length === 6) void verify(value);
                }} />
              <button type="submit" className="button wide" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Continue"}</button>
            </form>
            <button type="button" className="text-link" disabled={busy} onClick={() => { void send(); }}>Send a new code</button>
            <button type="button" className="text-link" disabled={busy} onClick={() => { setStep("email"); setProblem(""); }}>Use another email</button>
          </>
        )}
        {problem && <p className="problem" role="alert">{problem}</p>}
      </div>
    </main>
  );
}
