"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";

import { prefillPayment } from "./prefill-payment";

/** One tap to copy, with the start and end in view so it can be checked. */
export function CopyAddress({ label, value, hint }: { readonly label: string; readonly value: string; readonly hint?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="copy-row" title={value} aria-label={`Copy ${label}`} onClick={() => {
      void navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1_800); }).catch(() => undefined);
    }}>
      <span><strong>{label}</strong><small>{value.length > 30 ? `${value.slice(0, 10)}…${value.slice(-8)}` : value}{hint ? `. ${hint}` : ""}</small></span>
      <b aria-live="polite">{copied ? <><Check aria-hidden="true" />Copied</> : <><Copy aria-hidden="true" />Copy</>}</b>
    </button>
  );
}

/** Shows only addresses the server returned as verified wallets of this person. */
export function ReceiveCard({ address, baseAddress = null, username, onLinkBase, onDone }: {
  readonly address: string | null;
  readonly baseAddress?: string | null;
  readonly username: string | null;
  readonly onLinkBase?: () => void;
  readonly onDone?: () => void;
}) {
  if (!address) return (
    <div className="add-money"><h2>Add money</h2>
      <p>Secure your account first. It takes one touch.</p>
      <a className="button wide" href="/onboarding">Set up account</a></div>
  );
  return (
    <div className="add-money">
      <h2>Add money</h2>
      <p>Telya moves USDC, the digital dollar, on Stellar and Base. You’re on Testnet, so nothing here is real money.</p>
      {username && <CopyAddress label="Your username" value={`@${username}`} hint="Anyone on Telya can pay it" />}
      <CopyAddress label="Your Stellar address" value={address} hint="Send only USDC here" />
      {baseAddress ? <CopyAddress label="Your Base address" value={baseAddress} hint="Send only USDC here" />
        : onLinkBase && <button type="button" className="copy-row" onClick={onLinkBase}><span><strong>Base wallet</strong><small>Optional. Needed only to pay from Base.</small></span><b>Link</b></button>}
      <div className="add-steps">
        <strong>Get free testnet USDC</strong>
        <ol>
          {!baseAddress && onLinkBase && <li><span>Add a Base wallet. Circle’s faucet can pay it directly.</span><button type="button" className="text-link" onClick={onLinkBase}>Add it</button></li>}
          <li><span>Copy your Base address{baseAddress ? " above" : ""}.</span></li>
          <li><span>Ask Circle’s faucet for USDC on Base Sepolia.</span>
            <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">Open faucet<ArrowUpRight aria-hidden="true" /></a></li>
          {baseAddress && <li><span>Bring it to Stellar. Fast takes about a minute, then payments need no wallet popup.</span>
            <button type="button" className="text-link" onClick={() => { onDone?.(); prefillPayment("Move 5 USDC from Base to Stellar"); }}>Move it</button></li>}
        </ol>
        {!baseAddress && <p>No wallet? Share your username. Anyone on Telya can pay you, and you need nothing else.</p>}
      </div>
      <details><summary>Why does my Stellar address start with C?</summary>
        <p>Addresses starting with G are controlled by one secret key. Yours is a smart account, so it starts with C: your passkey controls it, there is no secret to lose, and it can set limits for agents. Other Telya users can pay it. Some wallets and faucets accept only G addresses.</p></details>
    </div>
  );
}
