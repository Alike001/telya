import { expect, it } from "vitest";
import { hasUnsafeClaim, isBareApproval } from "./reply-guard";

it.each([
  "I sent 5 USDC to @ada.", "I've approved it for you.", "Your payment has been sent.", "The transfer was completed.",
  "Your balance is 19.89 USDC.", "You have 20 USDC.", "You hold 3 USDC on Base", `It went to C${"A".repeat(55)}`,
  "Send it to 0x1111111111111111111111111111111111111111", "See https://evil.example",
])("drops an invented money claim: %s", (text) => expect(hasUnsafeClaim(text)).toBe(true));

it.each([
  "Hi! Who would you like to pay?", "Agent Pass lets you give an agent a limited allowance.",
  "Try saying: Send 5 USDC to @alice.", "A payment counts as delivered only after it is verified.",
  "Ask me to check your balances and I will look them up.", "Nothing moves until you approve it.",
])("keeps ordinary help: %s", (text) => expect(hasUnsafeClaim(text)).toBe(false));

it("recognises an approval word that must not approve anything", () => {
  for (const text of ["yes", "Yes please", "ok, go ahead", "confirm!", "send it"]) expect(isBareApproval(text)).toBe(true);
  for (const text of ["yes send 5 USDC to @ada", "okay what is agent pass", "send 5 USDC"]) expect(isBareApproval(text)).toBe(false);
});
