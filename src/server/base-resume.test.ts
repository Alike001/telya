import { expect, it, vi } from "vitest";
import { checkUnrecordedBaseTransfer, RESUME_WINDOW_MS } from "./base-resume";

const sender = `0x${"1".repeat(40)}`, recipient = `0x${"2".repeat(40)}`, hash = `0x${"a".repeat(64)}`;
const data = `0x${(10_000_000n).toString(16).padStart(64, "0")}`;
function run(options: { pending?: string; logs?: unknown[]; age?: number; recorded?: boolean; fail?: boolean; code?: string; lastAsked?: number; declined?: boolean } = {}) {
  const calls: { fromBlock: string; toBlock: string; topics: string[] }[] = [];
  const request = vi.fn(async (method: string, params: readonly unknown[]) => {
    if (options.fail) throw new Error("rpc");
    if (method === "eth_getTransactionCount") return params[1] === "pending" ? options.pending ?? "0x2" : "0x2";
    if (method === "eth_blockNumber") return "0x2710";
    if (method === "eth_getCode") return options.code ?? "0x";
    if (method === "eth_getBlockByNumber") {
      // Five blocks a second, head at "now".
      const back = 10_000 - Number(params[0]);
      return { timestamp: `0x${Math.floor((10 * RESUME_WINDOW_MS) / 1_000 - back / 5).toString(16)}` };
    }
    calls.push(params[0] as never);
    return calls.length === 1 ? options.logs ?? [] : [];
  });
  const result = checkUnrecordedBaseTransfer({
    rpc: { request: request as never }, sender, recipient, amount: "10", now: 10 * RESUME_WINDOW_MS,
    authorizedAt: 10 * RESUME_WINDOW_MS - (options.age ?? 20 * 60_000), ...(options.lastAsked === undefined ? {} : { lastAuthorizedAt: 10 * RESUME_WINDOW_MS - options.lastAsked }),
    ...(options.declined ? { declined: true } : {}), isRecorded: async () => options.recorded ?? false,
  });
  return { result, calls };
}

it("allows another approval only when the chain shows nothing left", async () => {
  const { result, calls } = run();
  await expect(result).resolves.toEqual({ status: "clear" });
  for (const call of calls) expect(Number(call.toBlock) - Number(call.fromBlock)).toBeLessThan(200);
  expect(Number(calls.at(-1)!.toBlock)).toBe(10_000);
  expect(calls[0]!.topics).toHaveLength(3);
});

it("finds a transfer whose hash was lost", async () => {
  await expect(run({ logs: [{ data, transactionHash: hash }] }).result).resolves.toEqual({ status: "found", transactionHash: hash });
});

it("ignores another amount and a transfer that belongs to another payment", async () => {
  await expect(run({ logs: [{ data: data.replace(/.$/, "1"), transactionHash: hash }] }).result).resolves.toEqual({ status: "clear" });
  await expect(run({ logs: [{ data, transactionHash: hash }], recorded: true }).result).resolves.toEqual({ status: "clear" });
});

it("refuses when the wallet is busy, unclear, too old or unreadable", async () => {
  await expect(run({ pending: "0x3" }).result).resolves.toEqual({ status: "in_flight" });
  await expect(run({ logs: [{ data, transactionHash: hash }, { data, transactionHash: hash.replaceAll("a", "b") }] }).result).resolves.toEqual({ status: "ambiguous" });
  await expect(run({ age: RESUME_WINDOW_MS + 1 }).result).resolves.toEqual({ status: "expired" });
  await expect(run({ fail: true }).result).rejects.toThrow();
});

it("searches the whole period by real block time, not an assumed block speed", async () => {
  const { result, calls } = run({ age: 5 * 60_000 });
  await result;
  // Five minutes plus a one-minute margin at five blocks a second.
  expect(Number(calls[0]!.fromBlock)).toBe(10_000 - 1_800);
  expect(calls.reduce((sum, call) => sum + Number(call.toBlock) - Number(call.fromBlock) + 1, 0)).toBe(1_801);
});

it("waits before asking a relayed wallet again, because its nonce proves nothing", async () => {
  const code = `0xef0100${"6".repeat(40)}`;
  await expect(run({ code, age: 60_000 }).result).resolves.toEqual({ status: "in_flight" });
  await expect(run({ code, lastAsked: 60_000 }).result).resolves.toEqual({ status: "in_flight" });
  await expect(run({ code }).result).resolves.toEqual({ status: "clear" });
});

it("lets a person change their mind right after refusing, but still searches for a transfer", async () => {
  const code = `0xef0100${"6".repeat(40)}`;
  await expect(run({ code, lastAsked: 5_000, declined: true }).result).resolves.toEqual({ status: "clear" });
  await expect(run({ code, lastAsked: 5_000, declined: true, logs: [{ data, transactionHash: hash }] }).result).resolves.toEqual({ status: "found", transactionHash: hash });
});
