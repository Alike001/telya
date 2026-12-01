import { describe, expect, it } from "vitest";

import { shortTitle } from "./chat-history.ts";
import { parseNaturalLanguageIntent } from "./intent-parser.ts";
import { parseReceived } from "./received.ts";

const row = { id: "p", sender: "kola", amount: "0.100000000000000000", network: "stellar", transactionHash: "a".repeat(64), at: "2026-12-01T04:43:32.000Z" };

describe("money received", () => {
  it("shows a verified payment with its sender", () => {
    expect(parseReceived({ received: [row] })).toEqual([row]);
  });
  it.each([{ transactionHash: "0xabc" }, { amount: "0" }, { amount: "x" }, { network: "solana" }])("drops %o", (change) => {
    expect(parseReceived({ received: [{ ...row, ...change }] })).toEqual([]);
  });
  it("never invents a list", () => { expect(parseReceived({})).toBeNull(); });
});

it.each([
  ["Send 0.1 USDC from Stellar to @webghost", "0.1 USDC to @webghost"],
  ["Agent Pass payment: send 0.1 USDC to @webghost on Stellar", "0.1 USDC to @webghost, by agent"],
  ["Where is my money?", "Where is my money?"],
])("shortens %s", (title, short) => { expect(shortTitle(title)).toBe(short); });

it.each(["Abeg send 5 USDC to @kola", "Abeg dash @kola 5 USDC", "Make you send 5 USDC give @kola"])("reads Pidgin exactly: %s", (text) => {
  expect(parseNaturalLanguageIntent(text)).toMatchObject({ kind: "payment", amount: "5", recipientInput: "@kola" });
});
