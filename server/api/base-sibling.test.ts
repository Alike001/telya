import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../payments/service.ts", async (original) => ({
  ...(await original<typeof import("../payments/service.ts")>()),
  getPaymentWithEvents: vi.fn(async (_user: unknown, id: string) => ({
    id, status: id === "other" ? "authorized" : "awaiting_confirmation", route_id: "base_to_stellar", source_network: "base", destination_network: "stellar",
    source_address: `0x${"1".repeat(40)}`, recipient_address: "CBOK3SPN2WHKWZAM3MTDCWGTFU4OVSZ24CQC7V7KKEOOS3Q5JWRFD3RU",
    expected_recipient_amount: "3.000000000000000000",
    fees: [{ kind: "provider", payer: "sender", asset: "USDC", amount: "0", label: "Circle CCTP Standard fee" }],
    events: [{ stage: "authorization", occurredAt: "2026-12-01T04:41:00Z" }],
  })),
}));
vi.mock("../../src/stellar/cctp.ts", async (original) => ({
  ...(await original<typeof import("../../src/stellar/cctp.ts")>()),
  stellarCctpConfigFromEnvironment: () => ({ forwarder: "CBOK3SPN2WHKWZAM3MTDCWGTFU4OVSZ24CQC7V7KKEOOS3Q5JWRFD3RU" }),
}));
const authorize = vi.hoisted(() => vi.fn(async () => ({ sourceAddress: `0x${"1".repeat(40)}` })));
vi.mock("../../src/server/base-cctp.ts", async (original) => ({
  ...(await original<typeof import("../../src/server/base-cctp.ts")>()), authorizeBaseCctpOperation: authorize,
}));

import { createBaseCctpAuthorizationHandler } from "./base-payments.ts";

const approve = (sibling: unknown, check = vi.fn()) => createBaseCctpAuthorizationHandler({
  authenticate: async () => ({ id: "u", privyUserId: "d", sessionId: "s", expiresAt: new Date("2030-01-01") }),
  checkTransfer: check as never, sibling: async () => sibling as never,
})(new Request("https://telya.test/api?id=p", { method: "POST", body: "{}" }));

beforeEach(() => { authorize.mockClear(); vi.stubEnv("BASE_SEPOLIA_RPC_URL", "https://rpc.example.test"); });
afterEach(() => { vi.unstubAllEnvs(); });

it("approves a request nobody else approved", async () => {
  expect((await approve(null)).status).toBe(200);
  expect(authorize).toHaveBeenCalledOnce();
});

it("never pays the same request twice when the other speed already left", async () => {
  const response = await approve({ id: "other", moved: true, authorized: false });
  expect(response.status).toBe(409);
  expect((await response.json()).error).toBe("request_already_paid");
  expect(authorize).not.toHaveBeenCalled();
});

it.each(["found", "in_flight", "ambiguous", "expired"])("holds when the other speed's check says %s", async (status) => {
  const response = await approve({ id: "other", moved: false, authorized: true }, vi.fn().mockResolvedValue({ status, transactionHash: "0xabc" }));
  expect(response.status).toBe(409);
  // The other payment's hash must never be attached to this one.
  expect(await response.json()).not.toHaveProperty("transactionHash");
  expect(authorize).not.toHaveBeenCalled();
});

it("allows the change of mind once the chain proves nothing left", async () => {
  expect((await approve({ id: "other", moved: false, authorized: true }, vi.fn().mockResolvedValue({ status: "clear" }))).status).toBe(200);
});
