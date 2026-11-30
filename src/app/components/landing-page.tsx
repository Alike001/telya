import Link from "next/link";
import { ArrowUp, ArrowUpRight, AudioLines, Fingerprint } from "lucide-react";

import { HeroAsk } from "./hero-ask";
import { Journey } from "./journey";
import { Logo } from "./logo";

const STELLAR_TX = "https://stellar.expert/explorer/testnet/tx/";

/** Public Testnet transactions, each checked against the network before listing. */
export const VERIFIED_EVIDENCE = [
  { what: "A passkey payment on Stellar, with the fee covered", amount: "0.1 USDC",
    links: [{ label: "View", href: `${STELLAR_TX}fc7e4e519b289903daacda57a45aa63ef2b630e17586e376e34ad40472389f7f` }] },
  { what: "From Base to Stellar, through Circle", amount: "0.1 USDC",
    links: [
      { label: "Sent", href: "https://sepolia.basescan.org/tx/0xe0c0780dfeaa155eb083b67021bfd738c8cc409c0968c0fa5047b4d3613c065e" },
      { label: "Delivered", href: `${STELLAR_TX}521d913b98b63b1bcae1bf381050cec39670f4d85dc945b1141c61a09a9946a4` },
    ] },
  { what: "An agent spending within its allowance", amount: "0.4 USDC",
    links: [
      { label: "Created", href: `${STELLAR_TX}bb683c78b369e43b2cbb91696cf13eecea086a5fb3d0efd14db3386718524f13` },
      { label: "Spent", href: `${STELLAR_TX}4aa9de4971dc8f300b3a4e326daabeeba74a987c9cc3b6969e137eae4b92ed84` },
    ] },
  { what: "The allowance revoked, the owner still in control", amount: "0.1 USDC",
    links: [
      { label: "Revoked", href: `${STELLAR_TX}82039abc17fbb334551fb218b6e050ba7abc9637f96e8605f4a66671409ea58c` },
      { label: "Owner paid", href: `${STELLAR_TX}249d59b88bdc9ef57d7a99491dfbb78382abe46a087d9265cb9f0b3b23825e28` },
    ] },
] as const;

/** Drawn from the app's own parts, and labelled so it is never mistaken for a payment. */
function ProductWindow() {
  return (
    <figure className="window" aria-label="Illustration of a payment in Telya">
      <div className="window-bar"><Logo /><span>Chat</span><span>Activity</span><span>Agent Pass</span><span>People</span><i>A</i></div>
      <div className="window-body">
        <p className="window-you">Send 25 USDC to Ada for the logo</p>
        <p className="window-telya">Found Ada. She receives on Stellar, and your money is on Base, so this goes through Circle.</p>
        <div className="window-card">
          <span className="avatar" aria-hidden="true">A</span>
          <p className="review-amount">25 USDC</p><p>to <strong>@ada</strong> on Stellar</p>
          <dl><div><dt>Ada gets</dt><dd>25 USDC</dd></div><div><dt>Circle fee</dt><dd>Free</dd></div></dl>
          <span className="window-approve"><Fingerprint aria-hidden="true" />Approve</span>
        </div>
        <div className="window-input"><span>Message Telya</span><i><AudioLines aria-hidden="true" /></i><b><ArrowUp aria-hidden="true" /></b></div>
      </div>
      <figcaption>Illustration. Not a live payment.</figcaption>
    </figure>
  );
}

export function LandingPage({ signInConfigured }: { readonly signInConfigured: boolean }) {
  return (
    <div className="land">
      <header className="land-top">
        <Logo />
        <nav aria-label="Page"><a href="#how">How it works</a><a href="#agents">For agents</a><a href="#proof">Proof</a><Link href="/docs">Docs</Link></nav>
        <div><Link className="plain" href="/signin">Sign in</Link><Link className="button" href="/app">Open Telya</Link></div>
      </header>
      <main>
        <section className="hero-calm">
          <h1>Just tell Telya who to pay.</h1>
          <p>Send digital dollars in your own words, typed or spoken. Telya finds the person, handles the networks, and stays with the payment until it arrives.</p>
          <HeroAsk />
          {!signInConfigured && <p role="status">Sign-in is not configured here, so payments are unavailable.</p>}
        </section>
        <ProductWindow />

        <section className="how" id="how">
          <h2>You say it. You approve it.<br />It gets there.</h2>
          <div className="how-grid">
            <article className="how-voice">
              <div aria-hidden="true"><i /><i /><i /><p>“Send two dollars to Ada”</p></div>
              <h3>Talk or type</h3><p>Telya answers, asks when something is unclear, and keeps your chats.</p>
            </article>
            <article className="how-approve">
              <div aria-hidden="true"><Fingerprint /></div>
              <h3>Approve with a touch</h3><p>Your fingerprint, face or PIN. No seed phrase, no network fee on Stellar. Saying yes is never enough.</p>
            </article>
            <article className="how-track">
              <div aria-hidden="true"><Journey source="base" destination="stellar" status="awaiting_attestation" /></div>
              <h3>Know where it is</h3><p>Every step as it really happens. Delivered means the right person has the right amount.</p>
            </article>
          </div>
        </section>

        <section className="agents" id="agents">
          <div>
            <h2>Let an AI agent spend, safely.</h2>
            <p>Agent Pass gives an agent a fixed allowance with an end date. The limit lives on Stellar, so going over it is refused by the network itself. You can end it at any time.</p>
            <Link className="button" href="/docs/agent-pass">How Agent Pass works</Link>
          </div>
          <figure className="pass" aria-label="Illustration of an Agent Pass">
            <p>Agent Pass</p><strong>16 USDC left</strong>
            <span className="pass-meter" aria-hidden="true"><i /></span>
            <dl><div><dt>Allowance</dt><dd>25 USDC</dd></div><div><dt>Ends</dt><dd>Tomorrow</dd></div></dl>
            <figcaption>Illustration</figcaption>
          </figure>
        </section>

        <section className="proof" id="proof">
          <h2>Don’t take our word for it.</h2>
          <p>Real transactions made with Telya on public test networks. Open any of them.</p>
          <ul>{VERIFIED_EVIDENCE.map((item) => (
            <li key={item.what}><span>{item.what}</span><strong>{item.amount}</strong>
              <span>{item.links.map((link) => <a key={link.href} href={link.href} target="_blank" rel="noreferrer">{link.label}<ArrowUpRight aria-hidden="true" /></a>)}</span></li>))}</ul>
          <p className="proof-note">Working today: Stellar to Stellar, and Base to Stellar. Base to Base is built and awaiting its first live payment. Not available yet: Stellar to Base.</p>
        </section>

        <section className="closing">
          <h2>Try it with test money.</h2>
          <p>Look around first. No account needed.</p>
          <Link className="button big" href="/app">Open Telya</Link>
        </section>
      </main>
      <footer className="land-foot"><Logo /><p>Runs on Stellar Testnet and Base Sepolia. No real money moves.</p>
        <nav aria-label="Footer"><Link href="/docs">Docs</Link><Link href="/docs/judge-walkthrough">Judge walkthrough</Link><a href="https://github.com/Alike001/telya" target="_blank" rel="noreferrer">GitHub</a></nav></footer>
    </div>
  );
}
