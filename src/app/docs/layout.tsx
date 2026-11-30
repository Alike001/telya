import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "../components/logo";
import { DocsNav } from "./docs-nav";

export const metadata: Metadata = { title: "Telya docs", description: "How Telya works, what is proven, and how to try it." };

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="docs">
      <header className="docs-top">
        <Link href="/" aria-label="Telya home"><Logo /></Link><span>Docs</span>
        <nav aria-label="Site"><a href="https://github.com/Alike001/telya" target="_blank" rel="noreferrer">GitHub</a><Link className="button" href="/app">Open the app</Link></nav>
      </header>
      <div className="docs-body"><DocsNav />{children}</div>
    </div>
  );
}
