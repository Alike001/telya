import { describe, expect, it } from "vitest";

import { continueDraft } from "./conversation-draft.ts";
import { parseNaturalLanguageIntent } from "./intent-parser.ts";
import { askedAbout, readSpoken } from "./spoken.ts";

const names = ["webghost", "kola"];

describe("speech", () => {
  it.each([
    ["Kindly sent one USDC to web ghost.", "1", "@webghost"],
    ["Abeg send 5 dollars give kola", "5", "@kola"],
    ["Can you send zero point one USDC to at webghost?", "0.1", "@webghost"],
    ["Send twenty five U.S.D.C. to Web Ghost", "25", "@webghost"],
    ["Pay kola two bucks", "2", "@kola"],
  ])("reads %s", (said, amount, recipientInput) => {
    expect(parseNaturalLanguageIntent(readSpoken(said, names).text)).toMatchObject({ kind: "payment", amount, recipientInput });
  });
  it("offers a near miss instead of using it", () => {
    const spoken = readSpoken("I said send 1 USDC to web ghosts.", names);
    expect(spoken.text).not.toContain("@");
    expect(spoken.guess).toBe("I said send 1 USDC to @webghost.");
  });
  it("offers nothing when two people are equally close", () => {
    expect(readSpoken("send 1 USDC to maryan", ["maryam", "maryas"]).guess).toBeNull();
  });
  it("leaves a number it cannot read exactly", () => {
    expect(readSpoken("send one two USDC to kola", names).text).toContain("one two USDC");
  });
  it("finishes the payment Telya asked about", () => {
    expect(askedAbout("Sure, how many USDC would you like to send to @webghost?", names)).toBe("webghost");
    expect(askedAbout("How much to @stranger?", names)).toBeNull();
    expect(continueDraft({ text: "Send USDC to @webghost", need: "amount" }, readSpoken("One USDC. One USDC.", names).text)).toBe("Send 1 USDC to @webghost");
  });
});

it.each(["How much I get?", "Wetin I get for account"])("%s asks for the balance", (text) => expect(parseNaturalLanguageIntent(text).kind).toBe("balance_check"));
it.each(["Where my money dey?", "My money don reach?"])("%s asks where the money is", (text) => expect(parseNaturalLanguageIntent(text).kind).toBe("activity_check"));
