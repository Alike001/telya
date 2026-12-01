export type ReceivedPayment = {
  readonly id: string;
  readonly sender: string | null;
  readonly amount: string;
  readonly network: "stellar" | "base";
  readonly transactionHash: string;
  readonly at: string | null;
};

/** Anything incomplete is dropped, so only verified money can be announced. */
export function parseReceived(value: unknown): readonly ReceivedPayment[] | null {
  const list = value && typeof value === "object" ? (value as Record<string, unknown>).received : null;
  if (!Array.isArray(list)) return null;
  return list.flatMap((item): ReceivedPayment[] => {
    const row = item && typeof item === "object" ? item as Record<string, unknown> : {};
    const network = row.network;
    if (typeof row.id !== "string" || (network !== "stellar" && network !== "base") ||
        typeof row.amount !== "string" || !/^\d+(?:\.\d+)?$/.test(row.amount) || !/[1-9]/.test(row.amount) ||
        typeof row.transactionHash !== "string" ||
        !(network === "stellar" ? /^[0-9a-f]{64}$/i : /^0x[0-9a-f]{64}$/i).test(row.transactionHash)) return [];
    return [{
      id: row.id, network, amount: row.amount, transactionHash: row.transactionHash,
      sender: typeof row.sender === "string" && /^[a-z0-9_]{3,30}$/i.test(row.sender) ? row.sender : null,
      at: typeof row.at === "string" && Number.isFinite(Date.parse(row.at)) ? row.at : null,
    }];
  });
}

export type PaymentSummary = { readonly sent: string; readonly received: string; readonly sentCount: number; readonly receivedCount: number };

export function parseSummary(value: unknown): PaymentSummary | null {
  const root = value && typeof value === "object" ? (value as Record<string, unknown>).summary : null;
  const row = root && typeof root === "object" ? root as Record<string, unknown> : {};
  const amount = (item: unknown): item is string => typeof item === "string" && /^\d+(?:\.\d+)?$/.test(item);
  const count = (item: unknown): item is number => Number.isSafeInteger(item) && Number(item) >= 0;
  return amount(row.sent) && amount(row.received) && count(row.sentCount) && count(row.receivedCount)
    ? { sent: row.sent, received: row.received, sentCount: row.sentCount, receivedCount: row.receivedCount } : null;
}

/** The same person always gets the same colour. */
export function tone(name: string): number {
  return [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 7) % 6;
}
