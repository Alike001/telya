import { describe, expect, it } from "vitest";
import { clarificationNeed, continueDraft } from "./conversation-draft";
import { parseNaturalLanguageIntent } from "./intent-parser";

describe("continuing a clarified payment", () => {
  it.each([
    ["Send 5 USDC", "recipient", "@ada", "Send 5 USDC to @ada"],
    ["Send 5 USDC", "recipient", "ada", "Send 5 USDC to @ada"],
    ["Send USDC to @ada", "amount", "5", "Send 5 USDC to @ada"],
    ["Send USDC to @ada", "amount", "$1,000", "Send 1000 USDC to @ada"],
    ["Pay @ada", "amount", "5 usdc", "Pay @ada 5 USDC"],
    ["Send 5 USDC to @ada", "source", "Base", "Send 5 USDC to @ada from Base"],
    ["Send 5 USDC to @ada from Base", "destination", "on Stellar.", "Send 5 USDC to @ada from Base, receiving on Stellar"],
  ] as const)("%s + %s", (text, need, reply, expected) => {
    const combined = continueDraft({ text, need }, reply);
    expect(combined).toBe(expected);
    expect(parseNaturalLanguageIntent(combined!).kind).toBe("payment");
  });

  it.each([
    ["recipient", "Check my balance"], ["recipient", "Send 9 USDC to @bob"], ["recipient", "cancel"],
    ["amount", "-5"], ["amount", "5 or 6"], ["amount", "0"], ["source", "either"], ["source", "not Base"],
  ] as const)("does not merge %s with %s", (need, reply) => {
    expect(continueDraft({ text: "Send USDC", need }, reply)).toBeNull();
  });

  it("recognises only questions a short reply can answer", () => {
    expect(clarificationNeed("Which network should the payment come from?")).toBe("source");
    expect(clarificationNeed("Which network should the recipient receive the USDC on?")).toBe("destination");
    expect(clarificationNeed("Which of your wallets should the payment use?")).toBeNull();
  });
});
