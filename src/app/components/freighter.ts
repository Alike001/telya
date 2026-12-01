import { Account, Address, Asset, Contract, Networks, TransactionBuilder, nativeToScVal, rpc } from "@stellar/stellar-sdk";

import { normalizeStellarUsdcAmount } from "../../stellar/usdc";

const RPC = "https://soroban-testnet.stellar.org";
const SAC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5").contractId(Networks.TESTNET);

/** Ask Freighter, Stellar's own wallet, for an address. It shares nothing else. */
export async function connectFreighter(): Promise<string> {
  const freighter = await import("@stellar/freighter-api");
  if (!(await freighter.isConnected()).isConnected) throw new Error("Freighter isn’t installed here. Get it at freighter.app, or use another way.");
  const access = await freighter.requestAccess();
  if (access.error || !/^G[A-Z2-7]{55}$/.test(access.address)) throw new Error("Freighter didn’t share an address.");
  const network = await freighter.getNetworkDetails();
  if (network.networkPassphrase !== Networks.TESTNET) throw new Error("Switch Freighter to Testnet, then try again.");
  return access.address;
}

/** Move USDC from Freighter to a Telya account. Freighter shows and signs the exact transaction. */
export async function fundFromFreighter(to: string, amountText: string): Promise<string> {
  const amount = normalizeStellarUsdcAmount(amountText);
  const from = await connectFreighter();
  const freighter = await import("@stellar/freighter-api");
  const server = new rpc.Server(RPC);
  const source: Account = await server.getAccount(from).catch(() => { throw new Error("That Freighter account isn’t open on Testnet yet."); });
  const built = new TransactionBuilder(source, { fee: "100000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(SAC).call("transfer", new Address(from).toScVal(), new Address(to).toScVal(), nativeToScVal(amount.raw, { type: "i128" }))).setTimeout(180).build();
  const prepared = await server.prepareTransaction(built).catch(() => { throw new Error("That Freighter account doesn’t have enough test USDC. Nothing moved."); });
  const signed = await freighter.signTransaction(prepared.toXDR(), { networkPassphrase: Networks.TESTNET, address: from });
  if (signed.error || !signed.signedTxXdr) throw new Error("You declined in Freighter, so nothing moved.");
  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signed.signedTxXdr, Networks.TESTNET));
  if (sent.status === "ERROR") throw new Error("Stellar didn’t accept that. Nothing moved.");
  const result = await server.pollTransaction(sent.hash, { attempts: 25 });
  if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error("Stellar hasn’t confirmed that yet. Check Freighter before trying again.");
  return sent.hash;
}
