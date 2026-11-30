import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { Logo } from "./logo";
import { Journey } from "./journey";

const STELLAR_TX = "https://stellar.expert/explorer/testnet/tx/";

/** Public Testnet transactions, each checked against the network before listing. */
export const VERIFIED_EVIDENCE = [
  { from: "Stellar", to: "Stellar", what: "Passkey payment, fee sponsored", amount: "0.1 USDC", line: "stellar",
    links: [{ label: "Arrived", href: `${STELLAR_TX}fc7e4e519b289903daacda57a45aa63ef2b630e17586e376e34ad40472389f7f` }] },
  { from: "Base", to: "Stellar", what: "Across networks, through Circle", amount: "0.1 USDC", line: "base",
    links: [
      { label: "Left", href: "https://sepolia.basescan.org/tx/0xe0c0780dfeaa155eb083b67021bfd738c8cc409c0968c0fa5047b4d3613c065e" },
      { label: "Arrived", href: `${STELLAR_TX}521d913b98b63b1bcae1bf381050cec39670f4d85dc945b1141c61a09a9946a4` },
    ] },
  { from: "Agent", to: "Payee", what: "Agent Pass used within its limit", amount: "0.4 USDC", line: "stellar",
    links: [
      { label: "Issued", href: `${STELLAR_TX}bb683c78b369e43b2cbb91696cf13eecea086a5fb3d0efd14db3386718524f13` },
      { label: "Used", href: `${STELLAR_TX}4aa9de4971dc8f300b3a4e326daabeeba74a987c9cc3b6969e137eae4b92ed84` },
    ] },
  { from: "Agent", to: "Payee", what: "Agent Pass revoked, owner still pays", amount: "0.1 USDC", line: "stellar",
    links: [
      { label: "Revoked", href: `${STELLAR_TX}82039abc17fbb334551fb218b6e050ba7abc9637f96e8605f4a66671409ea58c` },
      { label: "Owner paid", href: `${STELLAR_TX}249d59b88bdc9ef57d7a99491dfbb78382abe46a087d9265cb9f0b3b23825e28` },
    ] },
] as const;

const ROUTES = [
  ["stellar", "stellar", "Open. Proven on Testnet"],
  ["base", "stellar", "Open. Proven on Testnet"],
  ["base", "base", "Open. First live trip still to come"],
  ["stellar", "base", "Not available yet"],
] as const;
const NAME = { stellar: "Stellar", base: "Base" } as const;

/** The network drawn as a map: two lines, one interchange, one destination. */
function LineMap() {
  return (
    <svg className="line-map" viewBox="0 0 1200 330" role="img" aria-label="A map of two payment lines. Stellar runs straight to the person you pay. Base changes at Circle, then joins the Stellar line.">
      <path className="track base" d="M-20 270 H560 L730 100 H760" />
      <path className="track stellar" d="M-20 100 H1220" />
      <path className="train" d="M-20 270 H560 L730 100 H1060" />
      <g className="stops">
        <circle cx="200" cy="270" r="11" /><circle cx="430" cy="270" r="11" /><circle cx="200" cy="100" r="11" /><circle cx="430" cy="100" r="11" /><circle cx="870" cy="100" r="11" />
      </g>
      <circle className="interchange" cx="620" cy="210" r="19" />
      <circle className="terminus" cx="1060" cy="100" r="22" />
      <g className="map-names">
        <text x="200" y="312">You say it</text><text x="430" y="312">You approve it</text>
        <text x="200" y="68">You say it</text><text x="430" y="68">You approve it</text>
        <text x="700" y="224">Circle</text><text x="870" y="68">Confirmed</text>
        <text className="big" x="1060" y="170">Delivered</text>
      </g>
      <g className="map-lines"><text x="0" y="248">Base</text><text x="0" y="78">Stellar</text></g>
    </svg>
  );
}

export function LandingPage({ signInConfigured }: { readonly signInConfigured: boolean }) {
  return (
    <div className="land">
      <header className="sign">
        <div className="sign-inner">
          <Logo /><span className="sign-tag">Testnet</span>
          <nav aria-label="Page"><a href="#trip">How it works</a><a href="#pass">Agent Pass</a><a href="#board">Proof</a><Link href="/docs">Docs</Link></nav>
          <Link className="sign-talk" href="/app">Open Telya</Link>
        </div>
      </header>
      <main>
        <section className="land-hero">
          <div className="land-words">
            <h1>Say where.<br />Watch it arrive.</h1>
            <div>
              <p>Telya sends digital dollars when you ask in your own words, and shows every stop until they are delivered.</p>
              <div className="land-actions"><Link className="button hero" href="/app">Try it now</Link><Link className="hero-link" href="/signin">Sign in or sign up</Link></div>
              {!signInConfigured && <p role="status">Sign-in is not configured here, so payments are unavailable.</p>}
            </div>
          </div>
          <LineMap />
        </section>

        <section className="land-trip" id="trip">
          <h2>One trip, start to finish</h2>
          <div className="trip">
            <div className="trip-say"><p>“Send 5 USDC to Ada”</p></div>
            <figure className="ticket-example">
              <p className="review-amount">5 USDC</p><p>to <strong>@ada</strong> on Stellar</p>
              <Journey source="base" destination="stellar" status="awaiting_attestation" />
              <figcaption>Illustration. Not a live payment.</figcaption>
            </figure>
            <div className="trip-notes">
              <p><strong>It finds Ada.</strong> A username leads to a wallet she has proved is hers.</p>
              <p><strong>It shows the whole fare.</strong> Amount, route and fees, before anything moves.</p>
              <p><strong>You approve.</strong> With your fingerprint, face or wallet. Saying yes is never enough.</p>
              <p><strong>It keeps watching.</strong> The last stop lights up only when the right person has the right amount.</p>
            </div>
          </div>
        </section>

        <section className="land-pass" id="pass">
          <div>
            <h2>A travel pass for your AI agent</h2>
            <p>Give an agent a fixed amount and an end date. Stellar itself refuses anything beyond them, and one approval from you ends it.</p>
            <Link className="button" href="/docs/agent-pass">How Agent Pass works</Link>
          </div>
          <figure className="pass-card" aria-label="Illustration of an Agent Pass">
            <div className="pass-top"><Logo /><span>Agent Pass</span></div>
            <p className="pass-amount">25 USDC</p>
            <div className="pass-meter" aria-hidden="true"><i /></div>
            <dl><div><dt>Used</dt><dd>9 USDC</dd></div><div><dt>Ends</dt><dd>In 24 hours</dd></div><div><dt>Over the limit</dt><dd>Refused</dd></div></dl>
            <figcaption>Illustration</figcaption>
          </figure>
        </section>

        <section className="land-board" id="board">
          <h2>Arrivals</h2>
          <p>Real Testnet transactions made with Telya. Open any of them in a public explorer.</p>
          <div className="board">
            <table>
              <thead><tr><th scope="col">From</th><th scope="col">To</th><th scope="col">Trip</th><th scope="col">Amount</th><th scope="col">Proof</th></tr></thead>
              <tbody>{VERIFIED_EVIDENCE.map((item) => (
                <tr key={item.what}><td><span className="line-dot" data-line={item.line} aria-hidden="true" />{item.from}</td><td>{item.to}</td><td>{item.what}</td><td>{item.amount}</td>
                  <td>{item.links.map((link) => <a key={link.href} href={link.href} target="_blank" rel="noreferrer">{link.label}<ArrowUpRight aria-hidden="true" /></a>)}</td></tr>))}</tbody>
            </table>
          </div>
        </section>

        <section className="land-routes">
          <h2>Lines in service</h2>
          <ul>{ROUTES.map(([from, to, state]) => (
            <li key={`${from}-${to}`} className={state.startsWith("Not") ? "closed" : ""}>
              <span className="route-line" aria-hidden="true"><i data-line={from} /><i data-line={to} /></span>
              <strong>{NAME[from]} to {NAME[to]}</strong><span>{state}</span></li>))}</ul>
        </section>
      </main>
      <footer className="land-foot">
        <Logo /><p>Stellar Testnet and Base Sepolia. Test money only.</p>
        <nav aria-label="Footer"><Link href="/docs">Docs</Link><Link href="/docs/judge-walkthrough">Judge walkthrough</Link><a href="https://github.com/Alike001/telya" target="_blank" rel="noreferrer">Source</a></nav>
      </footer>
    </div>
  );
}
