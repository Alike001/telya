"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";

/** Shows only an address the server returned as a verified wallet of this user. */
export function ReceiveCard({ address, username }: {
  readonly address: string | null;
  readonly username: string | null;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="side-card">
      <h2>Receive</h2>
      {address ? (
        <>
          {username && <p>Telya users can pay you at <strong>@{username}</strong>.</p>}
          <p>Your verified Stellar address, for USDC on Stellar Testnet:</p>
          <code className="address" title={address}>{address}</code>
          <button type="button" className="button quiet" onClick={() => { void copy(); }}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "Copied" : "Copy address"}
          </button>
          <details>
            <summary>Get test USDC</summary>
            <p>
              Request USDC on Stellar Testnet from Circle and paste this address. Faucets may not accept
              smart account addresses that start with C. If it is refused, ask another Telya user to pay your username.
            </p>
            <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">
              Open Circle faucet <ExternalLink aria-hidden="true" />
            </a>
          </details>
        </>
      ) : (
        <>
          <p>Create or connect your passkey account to get an address and a username.</p>
          <a className="button" href="/onboarding">Set up account</a>
        </>
      )}
    </div>
  );
}
