import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ status: "authorized" }));
vi.mock("../payments/service.ts", async (original) => ({
  ...(await original<typeof import("../payments/service.ts")>()),
  getPaymentWithEvents: vi.fn(async () => ({
    id: "p", status: state.status, route_id: "base_to_base", source_network: "base",
    source_address: `0x${"1".repeat(40)}`, recipient_address: `0x${"2".repeat(40)}`,
    expected_recipient_amount: "10.000000000000000000",
    events: [{ stage: "authorization", occurredAt: "2026-11-30T12:58:13Z" }],
  })),
}));
const authorize = vi.hoisted(() => vi.fn(async () => ({ sourceAddress: "s", recipientAddress: "r", amount: "10" })));
vi.mock("../../src/server/base-cctp.ts", async (original) => ({
  ...(await original<typeof import("../../src/server/base-cctp.ts")>()), authorizeBaseDirectOperation: authorize,
}));

import { createBaseDirectPaymentHandler } from "./base-payments.ts";

const user = { id: "u", privyUserId: "d", sessionId: "s", expiresAt: new Date("2030-01-01") };
const approve = (check: ReturnType<typeof vi.fn>) => createBaseDirectPaymentHandler({
  authenticate: async () => user, checkTransfer: check as never,
})(new Request("https://telya.test/api?id=p", { method: "POST", body: "{}" }));

beforeEach(() => { authorize.mockClear(); vi.stubEnv("BASE_SEPOLIA_RPC_URL", "https://rpc.example.test"); state.status = "authorized"; });
afterEach(() => { vi.unstubAllEnvs(); });

it("approves again only after the chain is proved clear", async () => {
  const check = vi.fn().mockResolvedValue({ status: "clear" });
  expect((await approve(check)).status).toBe(200);
  expect(check).toHaveBeenCalledWith(expect.objectContaining({ amount: "10", recipient: `0x${"2".repeat(40)}`, authorizedAt: Date.parse("2026-11-30T12:58:13Z") }));
});

it.each(["found", "in_flight", "ambiguous", "expired"])("never authorizes a second transfer when the check says %s", async (status) => {
  const response = await approve(vi.fn().mockResolvedValue({ status, transactionHash: "0xabc" }));
  expect(response.status).toBe(409);
  expect(authorize).not.toHaveBeenCalled();
});

it("fails closed when the chain cannot be read", async () => {
  expect((await approve(vi.fn().mockRejectedValue(new Error("rpc")))).status).toBe(503);
  expect(authorize).not.toHaveBeenCalled();
});

it("does not delay a first approval", async () => {
  state.status = "awaiting_confirmation";
  const check = vi.fn();
  expect((await approve(check)).status).toBe(200);
  expect(check).not.toHaveBeenCalled();
});
