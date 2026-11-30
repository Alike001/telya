import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Fingerprint } from "lucide-react";

const STELLAR_TX = "https://stellar.expert/explorer/testnet/tx/";

/** Public Testnet transactions, each checked against the network before listing. */
export const VERIFIED_EVIDENCE = [
  {
    title: "Passkey payment on Stellar",
    detail: "0.1 USDC delivered to the exact recipient, network fee sponsored.",
    links: [{ label: "Transaction", href: `${STELLAR_TX}fc7e4e519b289903daacda57a45aa63ef2b630e17586e376e34ad40472389f7f` }],
  },
  {
    title: "Base to Stellar, with Circle CCTP",
    detail: "0.1 USDC burned on Base and the same amount credited on Stellar.",
    links: [
      { label: "Base", href: "https://sepolia.basescan.org/tx/0xe0c0780dfeaa155eb083b67021bfd738c8cc409c0968c0fa5047b4d3613c065e" },
      { label: "Stellar", href: `${STELLAR_TX}521d913b98b63b1bcae1bf381050cec39670f4d85dc945b1141c61a09a9946a4` },
    ],
  },
  {
    title: "Agent Pass, start to finish",
    detail: "An allowance created, spent within its limit, then revoked. The owner kept control.",
    links: [
      { label: "Create", href: `${STELLAR_TX}bb683c78b369e43b2cbb91696cf13eecea086a5fb3d0efd14db3386718524f13` },
      { label: "Spend", href: `${STELLAR_TX}4aa9de4971dc8f300b3a4e326daabeeba74a987c9cc3b6969e137eae4b92ed84` },
      { label: "Revoke", href: `${STELLAR_TX}82039abc17fbb334551fb218b6e050ba7abc9637f96e8605f4a66671409ea58c` },
      { label: "Owner pays", href: `${STELLAR_TX}249d59b88bdc9ef57d7a99491dfbb78382abe46a087d9265cb9f0b3b23825e28` },
    ],
  },
] as const;

const STEPS = [
  ["Say it", "Type or speak a payment the way you would tell a friend."],
  ["Check it", "See who gets paid, how much arrives, the route and every fee."],
  ["Approve it", "Confirm with your passkey or wallet. Telya never signs for you."],
  ["Follow it", "Watch each real stage until the recipient and amount are verified."],
] as const;

const ROUTES = [
  ["Stellar", "Stellar", "Verified on Testnet", "ok"],
  ["Base", "Stellar", "Verified on Testnet", "ok"],
  ["Base", "Base", "Built, awaiting a live test", "wait"],
  ["Stellar", "Base", "Not available yet", "off"],
] as const;

export function LandingPage({ signInConfigured }: { readonly signInConfigured: boolean }) {
  return (
    <div className="landing">
      <header className="landing-header shell">
        <span className="wordmark">Telya<span aria-hidden="true">.</span></span>
        <nav className="landing-nav" aria-label="Page sections">
          <a href="#how">How it works</a>
          <a href="#agents">Agent Pass</a>
          <a href="#proof">Proof</a>
          <Link href="/docs">Docs</Link>
        </nav>
        <div className="app-header-actions">
          <span className="testnet-tag">Testnet</span>
          <Link className="button" href="/app">Open the app</Link>
        </div>
      </header>

      <main>
        <section className="landing-hero shell">
          <div>
            <h1>Send digital dollars by <em>saying so.</em></h1>
            <p>
              Tell Telya who to pay and how much. It finds the person, works out the route,
              and shows you where your money is until it arrives.
            </p>
            <div className="landing-actions">
              <Link className="button" href="/app">
                <Fingerprint aria-hidden="true" /> Open Telya
              </Link>
              <Link className="button quiet" href="/docs/getting-started">See how it works</Link>
            </div>
            <p className="landing-note">Look around without an account. No seed phrase. Test money only.</p>
            {!signInConfigured && <p className="landing-note" role="status">Sign-in is not configured here, so payments are unavailable.</p>}
          </div>

          <figure className="devices" aria-label="Illustration of paying and tracking in Telya">
            <div className="phone back" aria-hidden="true">
              <p className="phone-title">Where is my money?</p>
              <ol>
                <li className="done"><span><Check /></span><div><strong>Approved</strong><small>With your wallet</small></div></li>
                <li className="done"><span><Check /></span><div><strong>Left Base</strong><small>Burn confirmed</small></div></li>
                <li className="done"><span><Check /></span><div><strong>Attested by Circle</strong><small>Amount matches</small></div></li>
                <li className="now"><span /><div><strong>Arriving on Stellar</strong><small>Checking the recipient</small></div></li>
                <li><span /><div><strong>Delivered and verified</strong></div></li>
              </ol>
            </div>
            <div className="phone front">
              <p className="phone-title">Telya</p>
              <div className="example-said">Send @alice 5 USDC from Base</div>
              <div className="phone-checks">
                <p><Check aria-hidden="true" /> Found @alice</p>
                <p><Check aria-hidden="true" /> Route: Base to Stellar</p>
                <p><Check aria-hidden="true" /> Checked your balance</p>
              </div>
              <div className="example-card">
                <p className="example-amount">5 USDC</p>
                <p className="example-to">to @alice on Stellar</p>
                <span className="phone-approve"><Fingerprint aria-hidden="true" /> Approve</span>
              </div>
              <div className="phone-input"><span>Ask Telya to send money</span><i /></div>
            </div>
            <figcaption>Illustration. Not a live payment.</figcaption>
          </figure>
        </section>

        <section className="landing-section shell" id="how">
          <h2>From sentence to settled</h2>
          <ol className="steps">
            {STEPS.map(([title, body]) => (
              <li key={title}><h3>{title}</h3><p>{body}</p></li>
            ))}
          </ol>
        </section>

        <section className="landing-talk shell" aria-labelledby="talk-title">
          <div className="talk-visual" aria-hidden="true"><div className="voice-orb listening"><i /><i /><i /></div><p>“Send two dollars to Ada”</p></div>
          <div>
            <h2 id="talk-title">Talk to it. It talks back.</h2>
            <p>Ask in your own words, by voice or text. Telya answers, remembers the conversation, and prepares the payment for you to check.</p>
            <p className="talk-rule">Saying “yes” never moves money. Only your approval on screen does.</p>
          </div>
        </section>

        <section className="landing-agents" id="agents">
          <div className="shell">
            <div>
              <h2>Give your agent an allowance, not your wallet.</h2>
              <p>
                Agent Pass sets a spending limit and an end date inside your Stellar smart account.
                The network itself refuses anything beyond it, and you can revoke it whenever you like.
              </p>
            </div>
            <ul>
              <li><Check aria-hidden="true" /><span><strong>Limited.</strong> Total spending is capped on-chain.</span></li>
              <li><Check aria-hidden="true" /><span><strong>Temporary.</strong> Every pass expires by itself.</span></li>
              <li><Check aria-hidden="true" /><span><strong>Revocable.</strong> One passkey approval ends it.</span></li>
              <li><Check aria-hidden="true" /><span><strong>Yours.</strong> You can always spend, with or without an agent.</span></li>
            </ul>
          </div>
        </section>

        <section className="landing-section shell" id="proof">
          <h2>Check it yourself</h2>
          <p className="section-lead">These are real Testnet transactions made with Telya. Open any of them in a public explorer.</p>
          <div className="proof-list">
            {VERIFIED_EVIDENCE.map((item) => (
              <article key={item.title}>
                <div><h3>{item.title}</h3><p>{item.detail}</p></div>
                <div className="proof-links">
                  {item.links.map((link) => (
                    <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                      {link.label} <ArrowUpRight aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section shell">
          <h2>Where money can move</h2>
          <ul className="routes">
            {ROUTES.map(([from, to, state, tone]) => (
              <li key={`${from}-${to}`} className={tone}>
                <span className="route-ends">{from} <ArrowRight aria-label="to" /> {to}</span>
                <span className="route-state">{state}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="landing-footer shell">
        <span className="wordmark">Telya<span aria-hidden="true">.</span></span>
        <p>Built on Stellar Testnet and Base Sepolia. A payment is complete only when the recipient and amount are verified.</p>
        <div>
          <a href="https://github.com/Alike001/telya" target="_blank" rel="noreferrer">Source code</a>
          <Link href="/docs">Docs</Link>
          <Link href="/docs/judge-walkthrough">Judge walkthrough</Link>
        </div>
      </footer>
    </div>
  );
}
