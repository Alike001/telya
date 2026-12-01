"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy } from "lucide-react";

import { AI_APPS, MCP_URL } from "./ai-apps";
import { Logo } from "../components/logo";
import { StellarLogo, UsdcLogo } from "../components/token-logos";

/** One address, no key. The person approves every payment in Telya. */
export function ConnectPage() {
  const [copied, setCopied] = useState("");
  const copy = (id: string, value: string) => { void navigator.clipboard.writeText(value).then(() => { setCopied(id); setTimeout(() => setCopied(""), 1_800); }).catch(() => undefined); };
  const button = (id: string, value: string, label: string) => <button type="button" className="button" onClick={() => copy(id, value)}>{copied === id ? <><Check aria-hidden="true" />Copied</> : <><Copy aria-hidden="true" />{label}</>}</button>;
  return (
    <main className="connect">
      <header><Link href="/" aria-label="Telya home"><Logo /></Link><Link className="text-link" href="/app">Open Telya</Link></header>
      <section className="connect-top">
        <div><h1>Pay people from your AI app.</h1><p>Add Telya once, then just ask. No key and no setup. Your AI prepares the payment and you approve it yourself.</p>
          <p className="connect-url"><code>{MCP_URL}</code>{button("url", MCP_URL, "Copy")}</p></div>
        <div className="connect-chat" aria-label="Example">
          <p>Pay Ada 5 dollars with Telya</p>
          <div className="chat-card"><header><UsdcLogo /><strong>5 USDC to @ada</strong></header><p>Nothing has moved. You review it and approve with your fingerprint, face or PIN.</p><span className="card-note"><StellarLogo />Lands on Stellar in seconds</span></div>
        </div>
      </section>
      <section className="connect-apps" aria-label="AI apps">{AI_APPS.map((app) => (
        <article key={app.id}><h2>{app.name}</h2><p>{app.how}</p>
          {app.add ? <a className="button" href={app.add} onClick={() => copy("url", MCP_URL)} {...(app.add.startsWith("https") ? { target: "_blank", rel: "noreferrer" } : {})}>Add to {app.name}<ArrowUpRight aria-hidden="true" /></a>
            : button(app.id, app.command ?? MCP_URL, app.command ? "Copy command" : "Copy address")}
          {app.steps && <details><summary>If nothing opens</summary><ol>{app.steps.map((step) => <li key={step}>{step}</li>)}</ol></details>}
          {app.command && <code>{app.command}</code>}</article>))}</section>
      <section className="connect-more">
        <div><h2>Then ask</h2><ul><li>Pay @webghost 1 USDC with Telya</li><li>Send 2 USDC from Base to @webghost on Stellar</li><li>Split 30 dollars between three of us, I’m @ada</li><li>Is @webghost on Telya?</li></ul></div>
        <div><h2>Want it to pay without asking?</h2><p>Make an Agent Pass with an amount and an end time. Your AI uses its key to pay alone, and Stellar refuses anything over the limit.</p><Link className="text-link" href="/app#agent-pass">Make an Agent Pass</Link></div>
        <div><h2>No account yet?</h2><p>The links open in a free demo wallet with real testnet dollars, so anyone can try it now.</p><Link className="text-link" href="/app">Open the demo wallet</Link></div>
      </section>
    </main>
  );
}
