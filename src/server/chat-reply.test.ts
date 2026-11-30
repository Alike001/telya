import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../server/payments/service.ts", async (original) => ({
  ...(await original<typeof import("../../server/payments/service")>()),
  getVerifiedSourceWallets: vi.fn(async () => [{ id: "w", network: "stellar", address: `C${"A".repeat(55)}` }]),
  listPayments: vi.fn(async () => ({ items: [{
    status: "awaiting_attestation", expected_recipient_amount: "0.100000000000000000", recipient_address: `C${"B".repeat(55)}`,
  }], nextCursor: null })),
}));
vi.mock("../../server/payments/balances.ts", () => ({ readVerifiedWalletBalances: vi.fn(async () => ({ w: "19.8900000" })) }));

import { generateReply } from "../../server/ai/reply";
import { composeReply } from "../../server/api/chat";
import { readVerifiedWalletBalances } from "../../server/payments/balances";

afterEach(() => vi.clearAllMocks());
const user = { id: "u" };
const answer = (content: string) => generateReply([{ role: "user", content: "hi" }], {
  apiKey: () => "k", fetch: (async () => Response.json({ choices: [{ message: { content } }] })) as typeof fetch,
});

describe("chat replies", () => {
  it("answers balances and status from records, never the model", async () => {
    const model = vi.fn();
    expect((await composeReply(user, "Check my balances", [], model)).text).toBe("You have 19.89 USDC on Stellar.");
    expect((await composeReply(user, "Where is my money?", [], model)).text)
      .toBe("Your payment in progress is 0.1 USDC to CBBBBB…BBBB. Status: waiting for Circle to attest it.");
    expect(model).not.toHaveBeenCalled();
  });

  it("does not guess a balance during an outage", async () => {
    vi.mocked(readVerifiedWalletBalances).mockRejectedValueOnce(new Error("rpc"));
    const { text } = await composeReply(user, "Check my balances", []);
    expect(text).toContain("won't guess");
    expect(text).not.toMatch(/\d/);
  });

  it("never treats yes as approval", async () => {
    const model = vi.fn();
    expect((await composeReply(user, "yes please", [], model)).text).toContain("never moves money");
    expect(model).not.toHaveBeenCalled();
  });

  it("converses with context and falls back when the model is unavailable", async () => {
    const model = vi.fn().mockResolvedValue("Hello! Who would you like to pay?");
    expect((await composeReply(user, "hello", [{ role: "assistant", content: "Hi" }], model)).text).toContain("Hello");
    expect(model).toHaveBeenCalledWith([{ role: "assistant", content: "Hi" }, { role: "user", content: "hello" }]);
    expect((await composeReply(user, "hello", [], vi.fn().mockResolvedValue(null))).text).toContain("Send 1 USDC");
  });

  it("drops a model reply that invents money facts", async () => {
    expect(await answer("I sent 5 USDC to Ada.")).toBeNull();
    expect(await answer("Your balance is 900 USDC.")).toBeNull();
    expect(await answer("**Hi there!** Who should I pay?")).toBe("Hi there! Who should I pay?");
  });

  it("is silent without a key or when the provider fails", async () => {
    expect(await generateReply([], { apiKey: () => undefined })).toBeNull();
    expect(await generateReply([], { apiKey: () => "k", fetch: (async () => new Response("", { status: 500 })) as typeof fetch })).toBeNull();
  });
});
