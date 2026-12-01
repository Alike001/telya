import Link from "next/link";
import { ArrowUpRight, Check, Fingerprint } from "lucide-react";

import { FlowDemo } from "./flow-demo";
import { HeroStory } from "./hero-story";
import { Understand } from "./understand";
import { ANSWERS } from "../docs/answers";
import { BaseLogo, StellarLogo, UsdcLogo } from "./token-logos";
import { Stories } from "./stories";
import { LandingAccount } from "./landing-account";
import { Logo } from "./logo";

const STELLAR_TX = "https://stellar.expert/explorer/testnet/tx/";

/** Public Testnet transactions, each checked against the network before listing. */
export const VERIFIED_EVIDENCE = [
  { what: "From Base to Stellar, fast: 27 seconds from approval", amount: "3 USDC",
    links: [{ label: "Sent", href: "https://sepolia.basescan.org/tx/0x0fd891d40a7f263f0218c4afd429530c2c0b0e0a19e20579c0dac9bae5422318" }, { label: "Delivered", href: `${STELLAR_TX}21868c82f04306d8e71a653f9641ad8b669ed421c7796ad4b2a5fb0cbe5978dd` }] },
  { what: "A username paid on Stellar, approved by fingerprint", amount: "0.1 USDC",
    links: [{ label: "View", href: `${STELLAR_TX}87fdc166fc14ff6b11552d703857b479f962298ced074f86b234bf6f89fb5de2` }] },
  { what: "An AI agent paid by itself, inside its allowance", amount: "0.1 USDC",
    links: [{ label: "Allowance", href: `${STELLAR_TX}f8740cc5f2054a2d81174da329f7e024d9ac4ab3777b146e5b5d9cb0cfe964bc` }, { label: "Paid", href: `${STELLAR_TX}532bdda00f51baa8590c2e6f2cbd8e5c8d3a808ef31875a6e7772f2b3e3aa837` }] },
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
        <section className="opener">
          <div className="hero-words">
            <h1>Say it.<br />Touch.<br />It’s there.</h1>
            <p>Tell Telya who to pay, the way you’d tell a friend. You approve with your finger. They get digital dollars, and you both get proof.</p>
            <div className="hero-go"><Link className="button big" href="/app">Try it, no sign-in</Link><a className="plain" href="https://youtu.be/3VpPL_NQNsc" target="_blank" rel="noreferrer">Watch the film</a></div>
            <p className="hero-tags"><span><StellarLogo />Built on Stellar</span><span><UsdcLogo />USDC</span><span>No seed phrase</span><span>English and Pidgin</span></p>
          </div>
          <HeroStory />
          {!signInConfigured && <p role="status">Sign-in is not configured here, so payments are unavailable.</p>}
        </section>
        <section className="routes" aria-label="What works today">
          <h2>What works today</h2>
          <ul>
            <li><i className="marks"><StellarLogo /><StellarLogo /></i><b>Stellar to Stellar</b><span>Seconds. Fee covered.</span><em className="yes"><Check aria-hidden="true" />Working</em></li>
            <li><i className="marks"><BaseLogo /><StellarLogo /></i><b>Base to Stellar</b><span>About a minute, or free in 20.</span><em className="yes"><Check aria-hidden="true" />Working</em></li>
            <li><i className="marks"><BaseLogo /><BaseLogo /></i><b>Base to Base</b><span>Seconds. A little gas.</span><em className="yes"><Check aria-hidden="true" />Working</em></li>
            <li className="off"><i className="marks"><StellarLogo /><BaseLogo /></i><b>Stellar to Base</b><span>Not until we can promise the exact amount.</span><em>Not yet</em></li>
          </ul>
        </section>
        <FlowDemo />
        <section className="bento">
          <h2>More than sending.</h2>
          <div>
            <article className="b-link"><h3>Pay people who aren’t here yet</h3><p>Send a link on WhatsApp or by email. They open it and the money is theirs: in a new Telya account, in Freighter, or at any Stellar address. Changed your mind? Take it back until they do.</p></article>
            <article className="b-mcp"><h3>Plug in any AI agent</h3><p>Telya is an MCP server. Add it to Claude, ChatGPT or Cursor in one click, with no key, and pay people by asking. You approve each one, or set a limit and Stellar enforces it.</p><Link className="text-link" href="/connect">Add it to your AI app</Link></article>
            <article className="b-demo"><h3>A demo that moves real testnet money</h3><p>No sign-in. We open a Stellar account in your browser, fund it on Stellar’s own exchange, and every payment has public proof.</p><Link className="button" href="/app">Open the demo wallet</Link></article>
          </div>
        </section>
        <Understand />
        <section className="why">
          <h2>Made for people, not for wallets.</h2>
          <div>
            <article className="w-touch"><div aria-hidden="true"><Fingerprint /></div><h3>Your finger is the key</h3><p>No seed phrase to write down or lose. Your account is on Stellar, and only you can open it.</p></article>
            <article className="w-name"><div aria-hidden="true"><s>CBOK3SPN…RFD3RU</s><b>@kola</b></div><h3>Pay a name</h3><p>No long addresses. Telya finds where they receive, and shows you before you approve.</p></article>
            <article className="w-speed"><div aria-hidden="true"><span><i /></span><span><i /></span></div><h3>Fast or free, you pick</h3><p>Stellar takes seconds. From Base, pay a tiny fee for about a minute, or wait 20 minutes for free.</p></article>
            <article className="w-proof"><div aria-hidden="true"><em><Check />Right person</em><em><Check />Exact amount</em><em><Check />Permanent</em></div><h3>Delivered means checked</h3><p>Three checks before Telya says it. Every receipt links to the public record.</p></article>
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
          </figure>
        </section>

        <Stories />

        <section className="proof" id="proof">
          <div className="proof-lead"><strong>27<small>seconds</small></strong>
            <p>That is how long 3 USDC took from Base to a verified delivery on Stellar, from the moment of approval. It is public. So are the rest.</p></div>
          <ul>{VERIFIED_EVIDENCE.slice(0, 4).map((item) => (
            <li key={item.what}><strong>{item.amount}</strong><span>{item.what}</span>
              <p>{item.links.map((link) => <a key={link.href} href={link.href} target="_blank" rel="noreferrer">{link.label}<ArrowUpRight aria-hidden="true" /></a>)}</p></li>))}</ul>
          <Link className="plain" href="/docs/judge-walkthrough">Every transaction, with links</Link>
        </section>

        <section className="answers">
          <h2>Straight answers</h2>
          <div>{ANSWERS.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
        </section>

        <section className="closing">
          <h2>You owe somebody.<br />You know it. We know it.</h2>
          <Link className="button big" href="/app">Settle it in a sentence</Link>
        </section>
      </main>
      <footer className="land-foot">
        <div className="foot-cols">
          <div><Logo /><p>Digital dollars, sent the way you speak.</p></div>
          <nav aria-label="Product"><b>Product</b><Link href="/app">Open Telya</Link><a href="#how">How it works</a><Link href="/docs/agent-pass">Agent Pass</Link></nav>
          <nav aria-label="Trust"><b>Trust</b><Link href="/docs/safety">What it can’t do</Link><a href="#proof">Proof</a><Link href="/docs/judge-walkthrough">Judge walkthrough</Link></nav>
          <nav aria-label="Build"><b>Build</b><Link href="/docs">Docs</Link><Link href="/docs/roadmap">Roadmap</Link><a href="https://youtu.be/3VpPL_NQNsc" target="_blank" rel="noreferrer">Film</a><a href="https://github.com/Alike001/telya" target="_blank" rel="noreferrer">GitHub</a><a href="/telya-pitch.pdf" target="_blank">Pitch deck</a></nav>
        </div>
        <p className="foot-note">On Stellar Testnet and Base Sepolia, so no real money moves. The people and payments in the stories are made up; the proof is not.</p>
        <p className="foot-word" aria-hidden="true">Telya<i /></p>
      </footer>
    </div>
  );
}
