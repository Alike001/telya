"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { DOC_GROUPS, searchDocs } from "./content";

export function DocsNav() {
  const path = usePathname();
  const [query, setQuery] = useState("");
  const pages = searchDocs(query);
  return (
    <aside className="docs-nav">
      <label className="search-field"><Search aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search docs" aria-label="Search docs" /></label>
      <nav aria-label="Documentation">
        {pages.length === 0 && <p className="muted" role="status">Nothing matches that.</p>}
        {DOC_GROUPS.map((group) => {
          const items = pages.filter((page) => page.group === group);
          return items.length > 0 && (
            <div key={group}><p>{group}</p>
              {items.map((page) => <Link key={page.slug} href={`/docs/${page.slug}`} aria-current={path === `/docs/${page.slug}` ? "page" : undefined}>{page.title}</Link>)}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
