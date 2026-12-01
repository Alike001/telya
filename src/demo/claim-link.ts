import { Keypair } from "@stellar/stellar-sdk";

import { openThrowaway } from "./throwaway";

/**
 * A payment link is a fresh Stellar account whose key is in the part of the link
 * after "#". Browsers never send that part to any server, including Telya's.
 * Whoever holds the link can take the money, and the sender can take it back
 * until someone does.
 */
export type ClaimLink = { readonly address: string; readonly secret: string; readonly amount: string; readonly name: string; readonly from: string; readonly createdAt: string };
const KEY = "telya.links.v1";

export function readLinks(): readonly ClaimLink[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(value) ? value.filter((item): item is ClaimLink => typeof item?.secret === "string" && /^S[A-Z2-7]{55}$/.test(item.secret) && typeof item.address === "string" && typeof item.amount === "string") : [];
  } catch {
    return [];
  }
}

function write(links: readonly ClaimLink[]): void {
  // Losing this would lose the way to take money back, so a failure must be seen.
  window.localStorage.setItem(KEY, JSON.stringify(links));
  window.dispatchEvent(new Event("telya:links-changed"));
}

export function findLink(address: string): ClaimLink | null { return readLinks().find((link) => link.address === address) ?? null; }
export function forgetLink(address: string): void { write(readLinks().filter((link) => link.address !== address)); }
export function claimUrl(link: Pick<ClaimLink, "secret" | "from">): string {
  return `${window.location.origin}/claim#${link.secret}${link.from ? `.${encodeURIComponent(link.from)}` : ""}`;
}

/** Saved on this device before any money can reach it. */
export async function createLink(input: { readonly amount: string; readonly name: string; readonly from: string }): Promise<ClaimLink> {
  const keypair = Keypair.random();
  const link: ClaimLink = { ...input, address: keypair.publicKey(), secret: keypair.secret(), createdAt: new Date().toISOString() };
  write([link, ...readLinks()]);
  await openThrowaway(keypair, null);
  return link;
}

export function parseClaimHash(hash: string): { readonly secret: string; readonly from: string } | null {
  const match = /^#?(S[A-Z2-7]{55})(?:\.([^.]{0,60}))?$/.exec(hash);
  if (!match) return null;
  try {
    Keypair.fromSecret(match[1]!);
    const from = decodeURIComponent(match[2] ?? "");
    return { secret: match[1]!, from: /^@?[a-z0-9_ ]{0,32}$/i.test(from) ? from : "" };
  } catch {
    return null;
  }
}
