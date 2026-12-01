import type { Network } from "./contracts.ts";

/**
 * One deterministic reading of money-critical text. The browser parser, the AI
 * boundary and saved-message validation all use it, so none of them can accept
 * an amount or network that another would read differently.
 */
export type PaymentAmountReading =
  | { readonly status: "found"; readonly amount: string }
  | { readonly status: "missing" }
  | { readonly status: "invalid" };

const AMOUNT_TOKEN =
  /^\$?((?:0|[1-9]\d*)(?:\.\d{1,7})?|[1-9]\d{0,2}(?:,\d{3})+(?:\.\d{1,7})?)(?:usdc|usd)?$/i;

/** Read exactly one positive amount, or refuse. It never picks between candidates. */
export function readPaymentAmount(text: string): PaymentAmountReading {
  const tokens = text.trim().split(/\s+/);
  const candidates: string[] = [];
  for (const [index, raw] of tokens.entries()) {
    const token = raw.replace(/^[("'“‘[]+/, "").replace(/[)"'”’\].,!?;:]+$/, "");
    if (!/^[-−–+]?[$]?[-−–+]?[\d.]*\d/.test(token)) continue;
    if (/^0x[0-9a-f]{40}$/i.test(token)) continue;
    const previous = tokens[index - 1] ?? "";
    if (/^(?:[-−–]|minus|negative)$/i.test(previous)) return { status: "invalid" };
    candidates.push(token);
  }
  if (candidates.length === 0) return { status: "missing" };
  const match = candidates.length === 1 ? AMOUNT_TOKEN.exec(candidates[0]!) : null;
  const amount = match?.[1]?.replaceAll(",", "");
  return amount && /[1-9]/.test(amount) ? { status: "found", amount } : { status: "invalid" };
}

export type NetworkInstruction = {
  readonly source: Network | null;
  readonly destination: Network | null;
  readonly conflict: boolean;
  /** True when the only wording is a bare "on X", which may describe either side. */
  readonly onlyOn: boolean;
};

const NETWORK = "(stellar|base)";
const SUFFIX = "(?:\\s+(?:sepolia|testnet|network|wallet))?";

function networksMatching(text: string, pattern: string): Network[] {
  return [...text.matchAll(new RegExp(pattern, "gi"))]
    .map((match) => match[1]!.toLowerCase() as Network);
}

/** Preserve every network the user named; contradictory wording must be clarified. */
export function readNetworkInstruction(text: string): NetworkInstruction {
  // A handle such as @base names a person, never a network.
  // Stellar is often typed or heard as "Steller".
  const cleaned = text.replace(/@[a-z0-9_]+/gi, "@").replace(/\bstell(?:er|a)\b/gi, "Stellar");
  if (new RegExp(`\\b(?:not|don['’]?t|never|avoid|without|except)\\b[^.!?]{0,24}\\b${NETWORK}\\b`, "i").test(cleaned)) {
    return { source: null, destination: null, conflict: true, onlyOn: false };
  }
  const sources = networksMatching(cleaned, `\\b(?:from|via|using)\\s+(?:my\\s+)?${NETWORK}\\b`);
  const destinations = [
    ...networksMatching(cleaned, `\\b(?:to|into)\\s+${NETWORK}\\b`),
    ...networksMatching(cleaned, `\\breceiv(?:e|es|ed|ing)\\s+on\\s+${NETWORK}\\b`),
  ];
  for (const match of cleaned.matchAll(
    new RegExp(`\\b${NETWORK}${SUFFIX}\\s*(?:to|->|→)\\s*${NETWORK}\\b`, "gi"),
  )) {
    sources.push(match[1]!.toLowerCase() as Network);
    destinations.push(match[2]!.toLowerCase() as Network);
  }
  // "on X" is the destination once a source is named; on its own it keeps its
  // established source meaning.
  const bareOn = networksMatching(
    cleaned.replace(/\breceiv(?:e|es|ed|ing)\s+on\b/gi, ""),
    `\\bon\\s+${NETWORK}\\b`,
  );
  const onlyOn = bareOn.length > 0 && sources.length === 0 && destinations.length === 0;
  if (sources.length === 0 && destinations.length === 0 && bareOn.length === 2 && bareOn[0] === bareOn[1] &&
      new RegExp(`\\bon\\s+${NETWORK}\\b.*\\bto\\b.*\\bon\\s+${NETWORK}\\b`, "i").test(cleaned)) {
    // "Send 2 on Stellar to @ada on Stellar" names both sides, and they agree.
    sources.push(bareOn[0]!);
    destinations.push(bareOn[1]!);
    return { source: bareOn[0]!, destination: bareOn[1]!, conflict: false, onlyOn: false };
  }
  (sources.length > 0 ? destinations : sources).push(...bareOn);

  const source = new Set(sources);
  const destination = new Set(destinations);
  if (source.size > 1 || destination.size > 1) {
    return { source: null, destination: null, conflict: true, onlyOn: false };
  }
  return {
    source: [...source][0] ?? null,
    destination: [...destination][0] ?? null,
    conflict: false,
    onlyOn,
  };
}

export function hasMultipleHandles(text: string): boolean {
  return new Set((text.match(/@[a-z0-9_]{3,30}/gi) ?? []).map((handle) => handle.toLowerCase())).size > 1;
}
