import { BASE_SEPOLIA_USDC, normalizeBaseUsdcAmount, type BaseRpc } from "../base/evm.ts";
import { getSqlClient } from "../../server/db/client.ts";

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const CHUNK = 190;
const PARALLEL = 6;
/** Base makes several blocks a second, so a longer window cannot be read reliably. */
export const RESUME_WINDOW_MS = 30 * 60 * 1_000;
/** A relayed send does not use the wallet's nonce, so time is the only safe signal. */
export const RELAY_WAIT_MS = 3 * 60 * 1_000;

export type ResumeCheck =
  | { readonly status: "clear" }
  | { readonly status: "found"; readonly transactionHash: string }
  | { readonly status: "in_flight" | "ambiguous" | "expired" };

const word = (address: string) => `0x${address.slice(2).toLowerCase().padStart(64, "0")}`;
const hex = (value: number) => `0x${value.toString(16)}`;

/** Block time has changed before, so read timestamps instead of assuming it. */
async function firstBlockSince(rpc: BaseRpc, end: number, since: number): Promise<number> {
  const before = async (number: number) => {
    const block = await rpc.request<{ timestamp?: unknown } | null>("eth_getBlockByNumber", [hex(number), false]);
    if (typeof block?.timestamp !== "string") throw new Error("Base block time is unavailable");
    return Number(BigInt(block.timestamp)) < since;
  };
  // Step back from the newest block: public nodes do not keep old history.
  let high = end;
  let step = 256;
  let low = Math.max(0, end - step);
  while (low > 0 && !await before(low)) {
    high = low;
    step *= 2;
    low = Math.max(0, end - step);
  }
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (await before(middle)) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * An approved payment with no recorded hash may still have left the wallet, for
 * example if the tab closed. Look on-chain before a second approval is offered.
 */
export async function checkUnrecordedBaseTransfer(input: {
  readonly rpc: BaseRpc;
  readonly sender: string;
  readonly recipient: string | null;
  readonly amount: string;
  readonly authorizedAt: number;
  /** The most recent time approval was asked for, if it was asked more than once. */
  readonly lastAuthorizedAt?: number;
  readonly declined?: boolean;
  readonly now?: number;
  readonly isRecorded?: (hash: string) => Promise<boolean>;
}): Promise<ResumeCheck> {
  const age = (input.now ?? Date.now()) - input.authorizedAt;
  if (!Number.isFinite(age) || age > RESUME_WINDOW_MS) return { status: "expired" };
  const [latest, pending, head] = await Promise.all([
    input.rpc.request<string>("eth_getTransactionCount", [input.sender, "latest"]),
    input.rpc.request<string>("eth_getTransactionCount", [input.sender, "pending"]),
    input.rpc.request<string>("eth_blockNumber", []),
  ]);
  if (BigInt(pending) > BigInt(latest)) return { status: "in_flight" };
  const end = Number(BigInt(head));
  const code = await input.rpc.request<string>("eth_getCode", [input.sender, "latest"]);
  if (typeof code !== "string") throw new Error("Base wallet type is unavailable");
  const lastAsked = input.lastAuthorizedAt ?? input.authorizedAt;
  if (!input.declined && code.toLowerCase().startsWith("0xef0100") && (input.now ?? Date.now()) - lastAsked < RELAY_WAIT_MS) {
    return { status: "in_flight" };
  }
  const start = await firstBlockSince(input.rpc, end, Math.floor((input.authorizedAt - 60_000) / 1_000));
  const value = normalizeBaseUsdcAmount(input.amount);
  const hashes = new Set<string>();
  const ranges: number[] = [];
  for (let from = start; from <= end; from += CHUNK) ranges.push(from);
  const read = async (from: number) => {
    const logs = await input.rpc.request<readonly { data?: unknown; transactionHash?: unknown }[]>("eth_getLogs", [{
      address: BASE_SEPOLIA_USDC,
      fromBlock: hex(from),
      toBlock: hex(Math.min(end, from + CHUNK - 1)),
      topics: [TRANSFER, word(input.sender), ...(input.recipient ? [word(input.recipient)] : [])],
    }]);
    if (!Array.isArray(logs)) throw new Error("Base transfer history is unavailable");
    for (const log of logs) {
      if (typeof log.data === "string" && /^0x[0-9a-f]{64}$/i.test(log.data) && BigInt(log.data) === value &&
          typeof log.transactionHash === "string") hashes.add(log.transactionHash.toLowerCase());
    }
  };
  for (let index = 0; index < ranges.length; index += PARALLEL) {
    await Promise.all(ranges.slice(index, index + PARALLEL).map(read));
  }
  const recorded = input.isRecorded ?? (async (hash: string) => {
    const rows = await getSqlClient()`
      SELECT 1 FROM payments WHERE source_transaction_hash = ${hash} OR destination_transaction_hash = ${hash} LIMIT 1`;
    return rows.length > 0;
  });
  const unknown: string[] = [];
  for (const hash of hashes) if (!await recorded(hash)) unknown.push(hash);
  if (unknown.length === 0) return { status: "clear" };
  return unknown.length === 1 ? { status: "found", transactionHash: unknown[0]! } : { status: "ambiguous" };
}

export const RESUME_MESSAGES = {
  in_flight: "Your wallet may still be sending this. Wait about three minutes, then try again. Nothing new was sent.",
  ambiguous: "Your wallet made more than one matching transfer. Check your wallet before paying again. Nothing new was sent.",
  expired: "This approval is too old to reuse. Check your wallet, then ask for the payment again.",
  unavailable: "Telya couldn't check whether this already left your wallet, so it won't ask you to approve again yet.",
  found: "This payment already left your wallet. Telya is checking it now.",
} as const;
