import { Keypair } from "@stellar/stellar-sdk";

const PREFIX = "telya_pass_";

/** Everything an agent needs to use one pass. Whoever holds it can spend what is left on that pass, and nothing else. */
export function encodePassKey(value: { readonly smartAccount: string; readonly ruleId: number; readonly secret: string }): string {
  return PREFIX + btoa(`${value.smartAccount}.${value.ruleId}.${value.secret}`).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function decodePassKey(text: string): { readonly smartAccount: string; readonly ruleId: number; readonly secret: string; readonly agentAddress: string } | null {
  try {
    if (!text.startsWith(PREFIX) || text.length > 400) return null;
    const match = /^(C[A-Z2-7]{55})\.([1-9]\d{0,9})\.(S[A-Z2-7]{55})$/.exec(atob(text.slice(PREFIX.length).replaceAll("-", "+").replaceAll("_", "/")));
    if (!match) return null;
    return { smartAccount: match[1]!, ruleId: Number(match[2]), secret: match[3]!, agentAddress: Keypair.fromSecret(match[3]!).publicKey() };
  } catch {
    return null;
  }
}
