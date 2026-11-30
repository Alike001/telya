import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, AudioLines, Check, Fingerprint } from "lucide-react";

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

/** One payment, told with people. Labelled so it is never mistaken for a real one. */
function Story() {
  return (
    <figure className="story" aria-label="Illustration: Ada asks Telya to send money to Kola, approves it, and Kola receives it">
      <div className="story-person">
        <Image src="/people/sender.jpg" alt="" width={640} height={768} priority sizes="(max-width: 860px) 46vw, 400px" />
        <p className="story-chip say"><AudioLines aria-hidden="true" />“Send 25 dollars to Kola”</p>
        <p className="story-chip touch"><Fingerprint aria-hidden="true" />Approved</p>
        <span className="story-name">Ada</span>
      </div>
      <div className="story-path" aria-hidden="true"><i /><b>$25</b></div>
      <div className="story-person">
        <Image src="/people/receiver.jpg" alt="" width={640} height={768} priority sizes="(max-width: 860px) 46vw, 400px" />
        <p className="story-chip got"><span><Check aria-hidden="true" /></span><span><strong>25 USDC</strong>from @ada</span></p>
        <span className="story-name">Kola</span>
      </div>
      <figcaption>Illustration. Not a live payment. Photos from Pexels.</figcaption>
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
        <Story />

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
          <p className="proof-note">Proven: Stellar to Stellar, in seconds, and Base to Stellar, which waits about 20 minutes for Base. Base to Base has moved test money and is awaiting its first verified completion. Not available yet: Stellar to Base.</p>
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
