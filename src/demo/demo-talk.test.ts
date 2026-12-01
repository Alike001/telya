import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";

import { decodePassKey, encodePassKey } from "../stellar/pass-key.ts";
import { parseClaimHash } from "./claim-link.ts";
import { answerDemo } from "./demo-talk.ts";

const state = { balance: "20.0000000", kola: "0", sent: [] };
const say = (text: string) => answerDemo(text, state);

describe("the demo wallet answers what people really type", () => {
  it.each([["send usdc to abu", "@abu"], ["hello send usdc to abu", "@abu"], ["Send USDC to @kola", "@kola"]])("%s asks how much with a card", (text, to) => expect(say(text).card).toEqual({ kind: "amount", to }));
  it.each([["hello send 10 USDC to abu", "@abu", "10"], ["@abu 10 USDC", "@abu", "10"], ["Abeg send 1 USDC give @kola", "@kola", "1"], ["send 5 dollars to kola", "@kola", "5"]])("%s prepares it", (text, to, amount) => expect(say(text).pay).toEqual({ to, amount }));
  it("asks who with a card", () => expect(say("send 10 usdc").card).toEqual({ kind: "person", amount: "10" }));
  it.each(["add recipent", "add recipient", "add a person"])("%s is never a dead end", (text) => expect(say(text).card?.kind).toBe("person"));
  it("adds by name", () => expect(say("add @abu").save).toBe("abu"));
  it("offers a link", () => expect(say("Send a link to a friend").card?.kind).toBe("missing"));
  it("explains itself, and never repeats one canned line", () => {
    const replies = ["hello there what can you", "what can you do", "hello", "can an AI spend for me?", "how do I connect claude", "why is stellar to base closed", "qwerty"].map((text) => say(text).text);
    expect(new Set(replies).size).toBeGreaterThanOrEqual(6);
    expect(replies.every((text) => text.length > 20)).toBe(true);
  });
  it.each(["hello there what can you", "what can you do", "what is this"])("%s is answered about Telya itself", (text) => expect(say(text).text).toMatch(/digital dollars|real demo wallet/));
  it("never prepares two people or a negative amount", () => {
    expect(say("Send 5 to @kola and 3 to @ada").pay).toBeUndefined();
    expect(say("Send -5 USDC to @kola").pay).toBeUndefined();
  });
});

it("keeps a pass key exact and refuses anything else", () => {
  const value = { smartAccount: `C${"A".repeat(55)}`, ruleId: 5, secret: Keypair.random().secret() };
  const key = encodePassKey({ ...value });
  expect(key).toMatch(/^telya_pass_[A-Za-z0-9_-]+$/);
  for (const bad of ["", "telya_pass_", "telya_pass_AAAA", key.slice(0, -4), `x${key}`]) expect(decodePassKey(bad)).toBeNull();
});

it("accepts only a whole claim key", () => {
  expect(parseClaimHash("#nope")).toBeNull();
  expect(parseClaimHash(`#S${"A".repeat(55)}`)).toBeNull();
});
