import { readNetworkInstruction, readPaymentAmount } from "./payment-text.ts";

/**
 * "Move 2 USDC to my Stellar" is a payment to an address this person already
 * proved. Returns the full, checkable wording, or null when nothing is certain.
 */
export function ownTransferText(text: string, own: { readonly stellar: string | null; readonly base: string | null }): string | null {
  const mine = /\b(?:to|into)\s+(?:me|myself|my(?:\s+own)?(?:\s+(stellar|base))?(?:\s+(?:account|wallet|address))?)\s*(?:$|[.,!?]|\bfrom\b|\bon\b)/i.exec(text.trim());
  const moves = /^(?:please\s+)?(?:move|bring|shift|top\s+up)\b/i.test(text.trim());
  if ((!mine && !moves) || /@|0x[0-9a-f]{40}|\b[GC][A-Z2-7]{55}\b/i.test(text)) return null;
  const amount = readPaymentAmount(text);
  if (amount.status !== "found") return null;
  const said = readNetworkInstruction(text);
  if (said.conflict) return null;
  const named = mine?.[1]?.toLowerCase() as "stellar" | "base" | undefined;
  const other = { stellar: "base", base: "stellar" } as const;
  const destination = named ?? said.destination ?? (said.source && !said.onlyOn ? other[said.source] : said.onlyOn ? said.source : "stellar");
  if (!destination) return null;
  const source = said.source && !said.onlyOn ? said.source : other[destination];
  const address = own[destination];
  if (source === destination || !address) return null;
  const label = { stellar: "Stellar", base: "Base" } as const;
  return `Send ${amount.amount} USDC from ${label[source]} to ${address} on ${label[destination]}`;
}
