import { BASE_SEPOLIA_USDC, normalizeBaseUsdcAmount, type BaseRpc } from "../base/evm.ts";
import { getSqlClient } from "../../server/db/client.ts";

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const BLOCK_MS = 2_000;
const CHUNK = 190;
export const RESUME_WINDOW_MS = 2 * 60 * 60 * 1_000;

export type ResumeCheck =
  | { readonly status: "clear" }
  | { readonly status: "found"; readonly transactionHash: string }
  | { readonly status: "in_flight" | "ambiguous" | "expired" };

const word = (address: string) => `0x${address.slice(2).toLowerCase().padStart(64, "0")}`;
const hex = (value: number) => `0x${value.toString(16)}`;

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
  const start = Math.max(0, end - Math.ceil((Math.max(0, age) + 60_000) / BLOCK_MS));
  const value = normalizeBaseUsdcAmount(input.amount);
  const hashes = new Set<string>();
  for (let from = start; from <= end; from += CHUNK) {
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
  in_flight: "Your wallet has a transaction in progress. Wait for it to finish, then try again. Nothing new was sent.",
  ambiguous: "Your wallet made more than one matching transfer. Check your wallet before paying again. Nothing new was sent.",
  expired: "This approval is too old to reuse. Check your wallet, then ask for the payment again.",
  unavailable: "Telya couldn't check whether this already left your wallet, so it won't ask you to approve again yet.",
  found: "This payment already left your wallet. Telya is checking it now.",
} as const;
