/** Show a stored amount without the database's trailing zeros. Display only. */
export function displayAmount(value: string): string {
  return value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
}

/** Exact decimal addition at seven places, the finest either network uses. */
export function addAmounts(amounts: readonly string[]): string {
  const units = amounts.reduce((sum, amount) => {
    const [whole = "0", fraction = ""] = amount.split(".");
    return sum + BigInt(whole) * 10_000_000n + BigInt(fraction.slice(0, 7).padEnd(7, "0"));
  }, 0n);
  return displayAmount(`${units / 10_000_000n}.${(units % 10_000_000n).toString().padStart(7, "0")}`);
}

/** A tiny gas estimate should read as tiny. It stays an estimate, and is never rounded to zero. */
export function displayFee(amount: string, asset: string): string {
  const value = Number(amount);
  if (asset !== "ETH" || !(value > 0) || value >= 0.0001) return `${displayAmount(amount)} ${asset}`;
  return "Under 0.0001 ETH";
}

const DAY_MS = 24 * 60 * 60 * 1_000;

/** A review the person can still act on. The server re-checks everything on approval. */
export function isActionable(payment: {
  readonly status: string;
  readonly routeId: string;
  readonly sourceTransactionHash: unknown;
  readonly destinationTransactionHash: unknown;
  readonly createdAt: string;
  readonly byAgent?: boolean;
}, now = Date.now()): boolean {
  if (payment.byAgent) return false;
  if (payment.sourceTransactionHash !== null || payment.destinationTransactionHash !== null) return false;
  if (payment.routeId === "stellar_to_base" || payment.routeId === "stellar_to_base_cctp") return false;
  const age = now - Date.parse(payment.createdAt);
  if (payment.status === "awaiting_confirmation") return age >= 0 && age < DAY_MS;
  // An approved Stellar payment belongs to the relayer; only Base can be asked again.
  return payment.status === "authorized" && payment.routeId.startsWith("base_") && age >= 0 && age < 30 * 60 * 1_000;
}

/** "Let's pay now" asks to see the waiting payment. It never approves it. */
export function asksForWaitingPayment(text: string): boolean {
  return /\bhow (?:do|can|should) i (?:approve|confirm)\b/i.test(text) ||
    /\b(?:let'?s|lets|let us) (?:pay|do it|go|send it|continue|finish)\b/i.test(text) ||
    /\b(?:open|show|see|find|where(?:'s| is)?|bring back|continue|finish|resume)\b.{0,40}\b(?:approv\w*|review|card|ticket|payment to approve|pending payment)\b/i.test(text) ||
    /\b(?:approv\w*|review|card|ticket|payment)\b.{0,40}\b(?:not|isn'?t|doesn'?t|won'?t|can'?t)\b.{0,20}\b(?:open|show|appear|find|see|there)/i.test(text) ||
    /\bnot (?:opening|showing|appearing)\b/i.test(text) ||
    /^(?:i want to |i'?d like to )?(?:approve|confirm|pay)(?: it| this| that| now| please)*[.!?]*$/i.test(text.trim());
}

export function suggestUsername(email: string | null | undefined): string {
  const local = (email ?? "").split("@")[0]!.split("+")[0]!.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);
  return local.length >= 3 ? local : "";
}

export type JourneyStop = { readonly label: string; readonly line: "stellar" | "base" | "circle" };

export function journeyStops(source: "stellar" | "base", destination: "stellar" | "base"): readonly JourneyStop[] {
  return source === destination
    ? [{ label: "Approved", line: source }, { label: "Sent", line: source }, { label: "Becoming permanent", line: source }, { label: "Delivered", line: source }]
    : [
        { label: "Approved", line: source }, { label: `Left ${source === "base" ? "Base" : "Stellar"}`, line: source },
        { label: "Through Circle", line: "circle" }, { label: `Arriving on ${destination === "base" ? "Base" : "Stellar"}`, line: destination },
        { label: "Delivered", line: destination },
      ];
}

/** How many stops are behind this payment. Only verified completion reaches the last one. */
export function stopsReached(status: string, direct: boolean): number {
  const stages: Record<string, readonly [direct: number, cross: number]> = {
    awaiting_confirmation: [0, 0], authorized: [1, 1], submitted: [2, 1], source_confirmed: [2, 2],
    awaiting_attestation: [2, 2], destination_submitted: [2, 3], destination_confirmed: [3, 4],
    recipient_verified: [3, 4], completed: [4, 5],
  };
  return stages[status]?.[direct ? 0 : 1] ?? 0;
}
