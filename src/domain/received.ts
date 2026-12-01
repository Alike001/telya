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
