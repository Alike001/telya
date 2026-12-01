import { Account, Address, Contract, Networks, TransactionBuilder, nativeToScVal, rpc, xdr } from "@stellar/stellar-sdk";
import { Ed25519Signer, signAuthEntryWithSigners } from "smart-account-kit";

/** Stellar itself refused the payment: over the limit, after the end time, or not enough money. */
export class AgentRefusedError extends Error {}

/**
 * Sign one USDC transfer with an Agent Pass key and ask Stellar whether it would
 * accept it. Nothing is sent here. The pass rule and its limit are checked by the
 * owner's smart account during this simulation, and again when it is submitted.
 */
export async function signAgentTransfer(input: {
  readonly server: rpc.Server;
  readonly token: string;
  readonly verifier: string;
  readonly smartAccount: string;
  readonly ruleId: number;
  readonly secret: string;
  readonly to: string;
  readonly amountRaw: bigint;
  /** Any existing account. It only pays for the simulation and signs nothing. */
  readonly source: string;
}): Promise<{ readonly func: string; readonly auth: readonly string[] }> {
  const call = new Contract(input.token).call("transfer", new Address(input.smartAccount).toScVal(),
    new Address(input.to).toScVal(), nativeToScVal(input.amountRaw, { type: "i128" }));
  const build = (auth?: xdr.SorobanAuthorizationEntry[]) => {
    const operation = call;
    if (auth) operation.body().invokeHostFunctionOp().auth(auth);
    return new TransactionBuilder(new Account(input.source, "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(operation).setTimeout(60).build();
  };
  const recorded = await input.server.simulateTransaction(build());
  if (!rpc.Api.isSimulationSuccess(recorded)) throw new AgentRefusedError("error" in recorded ? recorded.error : "Stellar refused this payment.");
  const entry = recorded.result?.auth[0];
  if (recorded.result?.auth.length !== 1 || !entry) throw new AgentRefusedError("Stellar asked for an unexpected authorization.");
  const { sequence } = await input.server.getLatestLedger();
  const signed = await signAuthEntryWithSigners(entry, [Ed25519Signer.fromSecret(input.secret, input.verifier)], {
    networkPassphrase: Networks.TESTNET, expiration: sequence + 60, contextRuleIds: [input.ruleId], authDigestScheme: "preimage-v1",
  }) as xdr.SorobanAuthorizationEntry;
  const enforced = await input.server.simulateTransaction(build([signed]));
  if (!rpc.Api.isSimulationSuccess(enforced)) throw new AgentRefusedError("error" in enforced ? enforced.error : "Stellar refused this payment.");
  return { func: call.body().invokeHostFunctionOp().hostFunction().toXDR("base64"), auth: [signed.toXDR("base64")] };
}
