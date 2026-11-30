import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { createIntentHandler } from "../../server/ai/intent";
import * as dbClient from "../../server/db/client";
import { PaymentInputError, validatePaymentIntentMessage } from "../../server/payments/service";
import { resolveConversationIntent } from "../app/components/conversation-intent";

afterEach(() => vi.restoreAllMocks());

async function parse(text: string, draft: Record<string, unknown> = {}) {
  const handler = createIntentHandler({
    authenticate: async () => ({}),
    apiKey: () => "test",
    fetch: (async () => Response.json({ choices: [{ message: { content: JSON.stringify({
      action: "send", amount: "5", asset: "USDC", recipient: "@ada",
      sourceNetwork: null, destinationNetwork: null, clarificationQuestion: null, ...draft,
    }) } }] })) as typeof fetch,
  });
  const response = await handler(new Request("https://telya.test/api/intent", {
    method: "POST", body: JSON.stringify({ text }),
  }));
  return await response.json() as Record<string, unknown>;
}

describe("AI intent boundary", () => {
  it("keeps a single explicit source network the user asked for", async () => {
    expect(await parse("Send 5 USDC to @ada from Base")).toMatchObject({
      status: "parsed", intent: { requestedSourceNetwork: "base", requestedDestinationNetwork: null },
    });
  });

  it("never accepts a positive amount for a negative request", async () => {
    expect((await parse("Send -5 USDC to @ada")).status).not.toBe("parsed");
  });

  it("normalizes a grouped amount without shrinking it", async () => {
    expect(await parse("Send 1,000 USDC to @ada", { amount: "1,000" }))
      .toMatchObject({ status: "parsed", intent: { amount: "1000" } });
    expect((await parse("Send 1,000 USDC to @ada", { amount: "1" })).status).not.toBe("parsed");
  });

  it("asks when the network wording conflicts", async () => {
    expect((await parse("Send 5 USDC to @ada from Base from Stellar")).status).toBe("needs_clarification");
  });

  it("does not let a draft drop the network in the browser", async () => {
    const request = vi.fn().mockResolvedValue(Response.json({ status: "parsed", intent: {
      action: "send", amount: "5", asset: "USDC", recipientInput: "@ada",
      requestedSourceNetwork: null, requestedDestinationNetwork: null,
    } }));
    await expect(resolveConversationIntent("Send 5 USDC to @ada from Base", "text", request))
      .resolves.toMatchObject({ requestedSourceNetwork: "base" });
  });

  it("does not consult AI for an unsafe amount", async () => {
    const request = vi.fn();
    await expect(resolveConversationIntent("Send -5 USDC to @ada", "text", request))
      .resolves.toMatchObject({ kind: "clarification" });
    expect(request).not.toHaveBeenCalled();
  });
});

describe("saved message validation", () => {
  function check(content: string, amount: string, source: "base" | null) {
    vi.spyOn(dbClient, "getSqlClient").mockReturnValue(vi.fn().mockResolvedValue([{ content }]) as never);
    return validatePaymentIntentMessage({ id: "u" }, {
      conversationId: "c", intentMessageId: "m", inputMode: "text",
      intent: { amount, asset: "USDC", recipientInput: "@ada",
        requestedSourceNetwork: source, requestedDestinationNetwork: null },
    });
  }

  it("accepts a grouped amount at full value and rejects a fragment of it", async () => {
    await expect(check("Send 1,000 USDC to @ada", "1000", null)).resolves.toBeUndefined();
    await expect(check("Send 1,000 USDC to @ada", "1", null)).rejects.toBeInstanceOf(PaymentInputError);
  });

  it("rejects a negative amount and a dropped network instruction", async () => {
    await expect(check("Send -5 USDC to @ada", "5", null)).rejects.toBeInstanceOf(PaymentInputError);
    await expect(check("Send 5 USDC to @ada from Base", "5", null)).rejects.toBeInstanceOf(PaymentInputError);
    await expect(check("Send 5 USDC to @ada from Base", "5", "base")).resolves.toBeUndefined();
  });
});
