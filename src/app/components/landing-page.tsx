import Link from "next/link";
import { ArrowUpRight, AtSign, Fingerprint, Gauge, ReceiptText } from "lucide-react";

import { FlowDemo } from "./flow-demo";
import { HeroAsk } from "./hero-ask";
import { Understand } from "./understand";
import { LandingAccount } from "./landing-account";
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
  { what: "From one Base wallet to another", amount: "0.1 USDC",
    links: [{ label: "View", href: "https://sepolia.basescan.org/tx/0x7a8a03cc053369feca69932f754a66860fa47de04d06d246f4aee6bf008a3903" }] },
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

export function LandingPage({ signInConfigured }: { readonly signInConfigured: boolean }) {
  return (
    <div className="land">
      <header className="land-top">
        <Logo />
        <nav aria-label="Page"><a href="#how">How it works</a><a href="#agents">For agents</a><a href="#proof">Proof</a><Link href="/docs">Docs</Link></nav>
        <LandingAccount />
      </header>
      <main>
        <section className="hero-calm">
          <h1>Just tell Telya who to pay.</h1>
          <p>Send digital dollars in your own words, typed or spoken. Telya finds the person, handles the networks, and stays with the payment until it arrives.</p>
          <HeroAsk />
          {!signInConfigured && <p role="status">Sign-in is not configured here, so payments are unavailable.</p>}
        </section>
        <FlowDemo />
        <Understand />
        <section className="why">
          <h2>What makes it yours</h2>
          <div>
            <article><Fingerprint aria-hidden="true" /><h3>No seed phrase</h3><p>Your account lives on Stellar and opens with your fingerprint, face or PIN. There is nothing to write down or lose.</p></article>
            <article><AtSign aria-hidden="true" /><h3>Pay a name</h3><p>Type @kola, not a long address. Telya finds where they receive and shows it before you approve.</p></article>
            <article><Gauge aria-hidden="true" /><h3>You choose the speed</h3><p>On Stellar it takes seconds. From Base, pay a tiny Circle fee for about a minute, or wait 20 minutes for free.</p></article>
            <article><ReceiptText aria-hidden="true" /><h3>Proof, not promises</h3><p>Delivered means checked: the right person, the exact amount. Every receipt links to the public record.</p></article>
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
          <p className="proof-note">Proven: Stellar to Stellar, in seconds, and Base to Stellar, which waits about 20 minutes for Base. Base to Base, in their wallet in seconds. The faster Base to Stellar option is new and awaiting its first live payment. Not available yet: Stellar to Base.</p>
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
