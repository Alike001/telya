import Link from "next/link";
import { DOC_GROUPS, DOCS } from "./content";

export default function DocsHome() {
  return (
    <main className="docs-home">
      <h1>How Telya works</h1>
      <p className="docs-lead">Ask for a payment in your own words. Telya prepares it, you approve it, and it shows you where your money is until it arrives.</p>
      <div className="landing-actions"><Link className="button" href="/docs/getting-started">Get started</Link><Link className="button quiet" href="/docs/judge-walkthrough">Judge walkthrough</Link></div>
      {DOC_GROUPS.map((group) => (
        <section key={group}><h2>{group}</h2>
          <ul>{DOCS.filter((page) => page.group === group).map((page) => (
            <li key={page.slug}><Link href={`/docs/${page.slug}`}><strong>{page.title}</strong><span>{page.summary}</span></Link></li>))}</ul>
        </section>
      ))}
    </main>
  );
}
