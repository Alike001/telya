import { Account, Address, Asset, Contract, Keypair, Networks, Operation, StrKey, TransactionBuilder, nativeToScVal, rpc } from "@stellar/stellar-sdk";

import { normalizeStellarUsdcAmount, stellarUsdcAmountFromRawUnits } from "../stellar/usdc";

/**
 * Disposable Testnet accounts that live in this browser. They are real accounts
 * making real Testnet payments: Stellar's friendbot opens them and Stellar's own
 * exchange supplies their test USDC. No Telya server key is involved, and they
 * can never be used on Mainnet.
 */
const HORIZON = "https://horizon-testnet.stellar.org";
const RPC = "https://soroban-testnet.stellar.org";
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC = new Asset("USDC", USDC_ISSUER);
const SAC = USDC.contractId(Networks.TESTNET);

export type SentPayment = { readonly hash: string; readonly amount: string; readonly to: string };
export const explorerTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;

async function horizon(path: string, init?: RequestInit): Promise<Record<string, unknown> | null> {
  const unsure = "Stellar hasn’t answered, so that may or may not have gone through. Check the balance before trying again.";
  const response = await fetch(`${HORIZON}${path}`, { cache: "no-store", ...init }).catch(() => { throw new Error(init?.method === "POST" ? unsure : "I can’t reach Stellar just now. Please try again."); });
  if (response.status >= 500) throw new Error(init?.method === "POST" ? unsure : "Stellar is busy. Please try again.");
  if (response.status === 404) return null;
  const value = await response.json() as Record<string, unknown>;
  if (!response.ok) throw new Error(describe(value));
  return value;
}

function describe(value: Record<string, unknown>): string {
  const codes = JSON.stringify((value.extras as { result_codes?: unknown } | undefined)?.result_codes ?? "");
  if (codes.includes("over_source_max") || codes.includes("too_few_offers")) return "Stellar’s test exchange is short of USDC right now. Please try again.";
  if (codes.includes("underfunded")) return "There isn’t enough test USDC for that. Nothing moved.";
  if (codes.includes("no_trust")) return "That account can’t receive USDC yet. Nothing moved.";
  return "Stellar didn’t accept that. Nothing moved. Please try again.";
}

/** Exact balance, or null when the account does not exist or cannot hold USDC. */
export async function readUsdc(address: string): Promise<string | null> {
  const account = await horizon(`/accounts/${address}`);
  const lines = Array.isArray(account?.balances) ? account.balances as Record<string, unknown>[] : [];
  const line = lines.find((item) => item.asset_code === "USDC" && item.asset_issuer === USDC_ISSUER);
  return typeof line?.balance === "string" ? line.balance : null;
}

async function classic(keypair: Keypair, operations: ReturnType<typeof Operation.payment>[]): Promise<string> {
  const account = await horizon(`/accounts/${keypair.publicKey()}`);
  if (typeof account?.sequence !== "string") throw new Error("That test account isn’t open yet. Please try again.");
  const builder = new TransactionBuilder(new Account(keypair.publicKey(), account.sequence), { fee: "20000", networkPassphrase: Networks.TESTNET });
  for (const operation of operations) builder.addOperation(operation);
  const transaction = builder.setTimeout(90).build();
  transaction.sign(keypair);
  const result = await horizon("/transactions", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `tx=${encodeURIComponent(transaction.toXDR())}` });
  if (typeof result?.hash !== "string" || result.successful !== true) throw new Error("Stellar didn’t confirm that. Nothing moved.");
  return result.hash;
}

/** Open a fresh account that can hold USDC. `usdc` buys test dollars for it on Stellar's exchange. */
export async function openThrowaway(keypair: Keypair, usdc: string | null): Promise<void> {
  if (!await horizon(`/accounts/${keypair.publicKey()}`)) {
    const response = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(keypair.publicKey())}`);
    if (!response.ok && !await horizon(`/accounts/${keypair.publicKey()}`)) throw new Error("Stellar’s test account service is busy. Please try again in a moment.");
  }
  const held = await readUsdc(keypair.publicKey());
  const operations = [
    ...(held === null ? [Operation.changeTrust({ asset: USDC })] : []),
    ...(usdc && Number(held ?? 0) < Number(usdc)
      ? [Operation.pathPaymentStrictReceive({ sendAsset: Asset.native(), sendMax: "2000", destination: keypair.publicKey(), destAsset: USDC, destAmount: usdc, path: [] })] : []),
  ];
  if (operations.length > 0) await classic(keypair, operations as ReturnType<typeof Operation.payment>[]);
}

/** Buy only what is missing on Stellar's exchange, so the balance comes back to `target`. Returns what was added. */
export async function refillThrowaway(keypair: Keypair, target: string): Promise<string> {
  const [whole = "0", part = ""] = (await readUsdc(keypair.publicKey()) ?? "0").split(".");
  const missing = normalizeStellarUsdcAmount(target).raw - BigInt(whole + part.padEnd(7, "0"));
  if (missing <= 0n) return "0";
  const amount = stellarUsdcAmountFromRawUnits(missing);
  await classic(keypair, [Operation.pathPaymentStrictReceive({ sendAsset: Asset.native(), sendMax: "3000", destination: keypair.publicKey(), destAsset: USDC, destAmount: amount, path: [] })] as unknown as ReturnType<typeof Operation.payment>[]);
  return amount;
}

/** Send USDC to any Stellar address, then read the result back from the network before calling it done. */
export async function sendFromThrowaway(keypair: Keypair, to: string, amountText: string): Promise<SentPayment> {
  const amount = normalizeStellarUsdcAmount(amountText);
  if (to === keypair.publicKey()) throw new Error("That is the same account. Nothing moved.");
  if (StrKey.isValidEd25519PublicKey(to)) {
    const hash = await classic(keypair, [Operation.payment({ destination: to, asset: USDC, amount: amount.decimal })]);
    return { hash, amount: amount.decimal, to };
  }
  if (!StrKey.isValidContract(to)) throw new Error("That isn’t a Stellar address. Nothing moved.");
  const server = new rpc.Server(RPC);
  const source = await server.getAccount(keypair.publicKey());
  const built = new TransactionBuilder(source, { fee: "100000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(SAC).call("transfer", new Address(keypair.publicKey()).toScVal(), new Address(to).toScVal(), nativeToScVal(amount.raw, { type: "i128" })))
    .setTimeout(90).build();
  const prepared = await server.prepareTransaction(built).catch(() => { throw new Error("Stellar refused that before sending it. Check the balance. Nothing moved."); });
  prepared.sign(keypair);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("Stellar didn’t accept that. Nothing moved.");
  const result = await server.pollTransaction(sent.hash, { attempts: 25 });
  if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(result.status === rpc.Api.GetTransactionStatus.FAILED ? "Stellar refused that payment. Nothing moved." : "Stellar hasn’t confirmed that yet. Check the link before trying again.");
  }
  return { hash: sent.hash, amount: amount.decimal, to };
}
