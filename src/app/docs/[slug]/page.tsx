import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { anchor, DOCS, type DocBlock } from "../content";

type Props = { readonly params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => DOCS.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = DOCS.find((item) => item.slug === slug);
  return { title: `${found?.title ?? "Docs"}: Telya docs`, description: found?.summary ?? "" };
}

function Block({ block }: { readonly block: DocBlock }) {
  switch (block.kind) {
    case "text": return <p>{block.text}</p>;
    case "note": return <p className="docs-note">{block.text}</p>;
    case "list": return <ul className="docs-list">{block.items.map((item) => <li key={item}>{item}</li>)}</ul>;
    case "say": return <div className="docs-say">{block.items.map((item) => <p key={item}>{item}</p>)}</div>;
    case "steps": return <ol className="docs-steps">{block.items.map(([title, detail]) => <li key={title}><strong>{title}</strong><span>{detail}</span></li>)}</ol>;
    case "links": return <ul className="docs-links">{block.items.map(([label, href]) => <li key={href}><a href={href} target="_blank" rel="noreferrer">{label}<ArrowUpRight aria-hidden="true" /></a></li>)}</ul>;
    case "table": return (
      <div className="docs-table"><table><thead><tr>{block.head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
        <tbody>{block.rows.map((row) => <tr key={row[0]}>{row.map((cell) => <td key={cell}>{cell}</td>)}</tr>)}</tbody></table></div>
    );
  }
}

export default async function DocPageView({ params }: Props) {
  const { slug } = await params;
  const at = DOCS.findIndex((item) => item.slug === slug);
  const page = DOCS[at];
  if (!page) notFound();
  const previous = DOCS[at - 1];
  const next = DOCS[at + 1];
  return (
    <>
      <main className="docs-page">
        <h1>{page.title}</h1>
        <p className="docs-lead">{page.summary}</p>
        {page.sections.map((section) => (
          <section key={section.title} id={anchor(section.title)}><h2>{section.title}</h2>
            {section.blocks.map((block, index) => <Block key={index} block={block} />)}</section>
        ))}
        <nav className="docs-next" aria-label="More pages">
          {previous ? <Link href={`/docs/${previous.slug}`}><small>Previous</small>{previous.title}</Link> : <span />}
          {next && <Link href={`/docs/${next.slug}`}><small>Next</small>{next.title}</Link>}
        </nav>
      </main>
      <aside className="docs-toc" aria-label="On this page"><p>On this page</p>
        {page.sections.map((section) => <a key={section.title} href={`#${anchor(section.title)}`}>{section.title}</a>)}</aside>
    </>
  );
}
