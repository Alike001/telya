import { expect, it } from "vitest";
import { ownTransferText } from "./own-transfer";
import { readNetworkInstruction, readPaymentAmount } from "./payment-text";

const own = { stellar: `C${"A".repeat(55)}`, base: `0x${"1".repeat(40)}` };

it.each(["Move 2 USDC to Stellar", "move 2 from Base to Stellar", "Send 2 USDC to me", "send 2 USDC from Base to myself", "Send 2 USDC to my Stellar account", "bring 2 USDC into my stellar wallet"])(
  "%s goes to this person's own Stellar account", (text) => {
    const full = ownTransferText(text, own)!;
    expect(full).toBe(`Send 2 USDC from Base to ${own.stellar} on Stellar`);
    expect(readPaymentAmount(full)).toEqual({ status: "found", amount: "2" });
    expect(readNetworkInstruction(full)).toMatchObject({ source: "base", destination: "stellar", conflict: false });
  });

it("goes the other way when asked", () => {
  expect(ownTransferText("Move 1 USDC from Stellar to Base", own)).toBe(`Send 1 USDC from Stellar to ${own.base} on Base`);
  expect(ownTransferText("Send 1 USDC to my Base wallet", own)).toBe(`Send 1 USDC from Stellar to ${own.base} on Base`);
});

it.each(["Send 2 USDC to @me_too", "Send 2 USDC to my friend", "Send 2 USDC to my mother", "what can you do", "move to Stellar", "Send USDC to me", `Send 2 to ${own.base}`, "move 2 from Base to Base", "Send 2 USDC to message"])(
  "never guesses from %s", (text) => expect(ownTransferText(text, own)).toBeNull());

it("needs an address this person proved", () => {
  expect(ownTransferText("Move 2 USDC to Stellar", { stellar: null, base: own.base })).toBeNull();
});
