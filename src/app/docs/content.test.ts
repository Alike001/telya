import { expect, it } from "vitest";
import { anchor, DOCS, searchDocs } from "./content";

it("gives every page and heading a unique address", () => {
  expect(new Set(DOCS.map((page) => page.slug)).size).toBe(DOCS.length);
  for (const page of DOCS) {
    const anchors = page.sections.map((section) => anchor(section.title));
    expect(new Set(anchors).size).toBe(anchors.length);
  }
});

it("finds a page by its words", () => {
  expect(searchDocs("revoke allowance").map((page) => page.slug)).toContain("agent-pass");
  expect(searchDocs("zzz")).toEqual([]);
});

it("links only complete transactions and does not oversell closed routes", () => {
  const all = JSON.stringify(DOCS);
  for (const [, hash] of all.matchAll(/\/tx\/((?:0x)?[0-9a-f]+)/g)) expect(hash!.replace("0x", "")).toHaveLength(64);
  expect(all).toContain('["Stellar to Base USDC","Closed for now"]');
});
