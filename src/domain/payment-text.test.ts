import { describe, expect, it } from "vitest";
import { hasMultipleHandles, readNetworkInstruction, readPaymentAmount } from "./payment-text";

describe("readPaymentAmount", () => {
  it.each([
    ["Send 5 USDC to @ada", "5"],
    ["Send 5USDC to @ada.", "5"],
    ["Pay @bob $12.50 from Base", "12.50"],
    ["Send 1,000 USDC to @ada", "1000"],
    ["Send 12,345.67 USDC to @ada", "12345.67"],
    ["Send 0.0000001 USDC to @alice", "0.0000001"],
    ["Send 0.1 USDC to 0xde67a35b322e5a31e8215b5245ca4e48d7977f71", "0.1"],
    ["Send 2 USDC to @alice123", "2"],
  ])("reads the exact amount in %s", (text, amount) => {
    expect(readPaymentAmount(text)).toEqual({ status: "found", amount });
  });

  it.each([
    "Send -5 USDC to @ada", "Send - 5 USDC to @ada", "Send −5 USDC to @ada",
    "Send minus 5 USDC to @ada", "Send $-5 to @ada", "Send 1,5 USDC to @ada",
    "Send 1,00 USDC to @ada", "Send 5k USDC to @ada", "Send 1e5 USDC to @ada",
    "Send 0 USDC to @ada", "Send 05 USDC to @ada", "Send 1 000 USDC to @ada",
    "Send 5 or 6 USDC to @ada", "Send 0.00000001 USDC to @ada", "Send 1.2.3 USDC to @ada",
  ])("never guesses an amount from %s", (text) => {
    expect(readPaymentAmount(text).status).toBe("invalid");
  });

  it("reports a missing amount", () => {
    expect(readPaymentAmount("Send USDC to @alice123")).toEqual({ status: "missing" });
  });
});

describe("readNetworkInstruction", () => {
  it.each([
    ["Send 5 USDC to @ada", null, null],
    ["Send 5 USDC to @ada from Base", "base", null],
    ["Send 5 USDC to @ada on Base", "base", null],
    ["Send 5 USDC to @ada using my Stellar wallet", "stellar", null],
    ["Send 5 USDC from Base to Stellar to @ada", "base", "stellar"],
    ["Send 5 USDC to Ada on Stellar from Base", "base", "stellar"],
    ["Send 5 USDC from Stellar to @ada on Base Sepolia", "stellar", "base"],
    ["Send 5 USDC to @ada, receiving on Stellar", null, "stellar"],
    ["Send 5 USDC to @ada Base -> Stellar", "base", "stellar"],
    ["Send 5 USDC from Base Sepolia to Stellar Testnet for @ada", "base", "stellar"],
    ["Send 5 USDC to @base", null, null],
  ])("keeps the explicit instruction in %s", (text, source, destination) => {
    expect(readNetworkInstruction(text)).toMatchObject({ source, destination, conflict: false });
  });

  it.each([
    "Send 5 USDC to @ada from Base from Stellar",
    "Send 5 USDC to @ada but not from Base",
    "Send 5 USDC to @ada, don't use Stellar",
  ])("asks instead of guessing for %s", (text) => {
    expect(readNetworkInstruction(text).conflict).toBe(true);
  });
});

it("detects more than one recipient handle", () => {
  expect(hasMultipleHandles("Send 5 to @ada and @bob")).toBe(true);
  expect(hasMultipleHandles("Send 5 to @ada. Yes, @Ada")).toBe(false);
});

it.each([
  ["Send 2 USDC on Steller to @alikedev on Steller.", "stellar", "stellar"],
  ["Send 2 USDC from Steller to @alikedev", "stellar", null],
  ["Send 2 USDC on Stellar to @ada on Stellar", "stellar", "stellar"],
  ["Send 2 USDC to @stella from Base", "base", null],
])("reads the network in %s", (text, source, destination) => {
  expect(readNetworkInstruction(text)).toMatchObject({ source, destination, conflict: false });
});

it("still refuses two different networks", () => {
  expect(readNetworkInstruction("Send 2 USDC on Stellar to @ada on Base").conflict).toBe(true);
});
