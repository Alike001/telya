/** Plain words for a refusal by Stellar. Anything unrecognised stays a refusal, never a success. */
export function explainAgentRefusal(message: string): string {
  const code = /Error\(Contract, #(\d+)\)/.exec(message)?.[1];
  if (code === "3221") return "Refused by Stellar. This is more than the pass has left. Nothing moved.";
  if (code === "10") return "Your Stellar account doesn’t have enough USDC for this. Add money, then try again. Nothing moved.";
  if (code === "13") return "That account can’t receive USDC on Stellar yet. Nothing moved.";
  if (/HostError|simulation|Error\(|contract/i.test(message)) return "Stellar refused this payment. The pass may have ended or be over its limit. Nothing moved.";
  return message;
}
