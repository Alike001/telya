import { Address, Asset, Contract, Keypair, Networks, Operation, StrKey, TransactionBuilder, hash, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { computeEntryAuthDigest } from "smart-account-kit";

import { signAgentTransfer } from "../stellar/agent-sign";
import { normalizeStellarUsdcAmount } from "../stellar/usdc";
import type { DemoPass } from "./demo-store";
import { sendFromThrowaway, USDC_ISSUER } from "./throwaway";

// Public Testnet contracts, the same ones real Telya accounts use.
const RPC = "https://soroban-testnet.stellar.org";
const VERIFIER = "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4";
const POLICY = "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5";
const USDC = new Asset("USDC", USDC_ISSUER).contractId(Networks.TESTNET);
const WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const server = () => new rpc.Server(RPC);
const signer = (key: Keypair) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("External"), new Address(VERIFIER).toScVal(), xdr.ScVal.scvBytes(key.rawPublicKey())]);

async function run(payer: Keypair, operation: xdr.Operation): Promise<{ hash: string; value: unknown }> {
  const stellar = server();
  const built = new TransactionBuilder(await stellar.getAccount(payer.publicKey()), { fee: "1000000", networkPassphrase: Networks.TESTNET }).addOperation(operation).setTimeout(90).build();
  const prepared = await stellar.prepareTransaction(built);
  prepared.sign(payer);
  const sent = await stellar.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("Stellar didn’t accept that. Nothing moved.");
  const result = await stellar.pollTransaction(sent.hash, { attempts: 30 });
  if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error("Stellar hasn’t confirmed that yet. Check the proof before trying again.");
  return { hash: sent.hash, value: result.returnValue ? scValToNative(result.returnValue) : null };
}

/**
 * The real thing with a throwaway owner: deploy a smart account, fund it, and add
 * a rule that lets one agent key spend up to `limit` USDC for about a day.
 */
export async function openDemoPass(payer: Keypair, limit: string, funds: string, onStep: (text: string) => void): Promise<DemoPass> {
  const stellar = server();
  const owner = Keypair.random();
  const agent = Keypair.random();
  onStep("Opening a smart account on Stellar");
  const deployed = await run(payer, Operation.createCustomContract({
    address: new Address(payer.publicKey()), wasmHash: Buffer.from(WASM, "hex"), salt: hash(Buffer.from(owner.rawPublicKey())),
    constructorArgs: [xdr.ScVal.scvVec([signer(owner)]), xdr.ScVal.scvMap([])],
  }));
  const account = String(deployed.value);
  if (!StrKey.isValidContract(account)) throw new Error("Stellar didn’t open the smart account. Please try again.");
  onStep("Writing the limit on Stellar");
  const { sequence } = await stellar.getLatestLedger();
  const symbol = (key: string, val: xdr.ScVal) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val });
  const rule = new Contract(account).call("add_context_rule",
    xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("CallContract"), new Address(USDC).toScVal()]),
    nativeToScVal("demo", { type: "string" }), xdr.ScVal.scvU32(sequence + 17_000), xdr.ScVal.scvVec([signer(agent)]),
    xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: new Address(POLICY).toScVal(), val: xdr.ScVal.scvMap([
      symbol("period_ledgers", xdr.ScVal.scvU32(17_280)), symbol("spending_limit", nativeToScVal(normalizeStellarUsdcAmount(limit).raw, { type: "i128" })),
    ]) })]));
  const simulated = await stellar.simulateTransaction(new TransactionBuilder(await stellar.getAccount(payer.publicKey()), { fee: "100", networkPassphrase: Networks.TESTNET }).addOperation(rule).setTimeout(60).build());
  const entry = rpc.Api.isSimulationSuccess(simulated) ? simulated.result?.auth[0] : undefined;
  const ruleId = rpc.Api.isSimulationSuccess(simulated) && simulated.result ? Number((scValToNative(simulated.result.retval) as { id?: unknown }).id) : NaN;
  if (!entry || !Number.isSafeInteger(ruleId)) throw new Error("Stellar couldn’t prepare the pass. Please try again.");
  const until = sequence + 200;
  const { authDigest } = computeEntryAuthDigest(Networks.TESTNET, entry, until, [0], "preimage-v1");
  const address = entry.credentials().address();
  address.signatureExpirationLedger(until);
  address.signature(xdr.ScVal.scvMap([
    symbol("context_rule_ids", xdr.ScVal.scvVec([xdr.ScVal.scvU32(0)])),
    symbol("signers", xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: signer(owner), val: xdr.ScVal.scvBytes(owner.sign(Buffer.from(authDigest))) })])),
  ]));
  await run(payer, Operation.invokeHostFunction({ func: rule.body().invokeHostFunctionOp().hostFunction(), auth: [entry] }));
  onStep("Putting test dollars behind it");
  await sendFromThrowaway(payer, account, funds);
  return { account, owner: owner.secret(), agent: agent.secret(), ruleId, limit, spent: "0" };
}

/** The agent pays alone. Stellar checks the limit, in simulation and again when it runs. */
export async function payFromDemoPass(payer: Keypair, pass: DemoPass, to: string, amount: string): Promise<string> {
  const signed = await signAgentTransfer({
    server: server(), token: USDC, verifier: VERIFIER, smartAccount: pass.account, ruleId: pass.ruleId, secret: pass.agent,
    to, amountRaw: normalizeStellarUsdcAmount(amount).raw, source: payer.publicKey(),
  });
  return (await run(payer, Operation.invokeHostFunction({ func: xdr.HostFunction.fromXDR(signed.func, "base64"), auth: signed.auth.map((item) => xdr.SorobanAuthorizationEntry.fromXDR(item, "base64")) }))).hash;
}
