import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { decodePassKey, encodePassKey } from "../stellar/pass-key.ts";
import { createMcpHandler, linkKey, MCP_TOOLS, prepareLink, requestLink } from "./mcp.ts";

const pass = { user: { id: "u" } } as never;
const relay = vi.fn();
const post = (body: unknown, token?: string) => new Request("https://telya.test/api/mcp", { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: typeof body === "string" ? body : JSON.stringify(body) });
const call = (name: string, args: unknown = {}) => ({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } });

describe("Telya over MCP", () => {
  const run = vi.fn(async (name: string) => ({ text: `ran ${name}` }));
  const handle = createMcpHandler({ relay, run, findPass: async (token) => token === "good" ? pass : null });
  const ask = async (body: unknown, token?: string) => (await handle(post(body, token))).json();

  it("introduces itself and speaks the version the agent asked for", async () => {
    expect((await ask({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } })).result).toMatchObject({ protocolVersion: "2025-03-26", serverInfo: { name: "telya" } });
    expect((await ask({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999" } })).result.protocolVersion).toBe("2025-06-18");
  });
  it("lists its tools, and only paying changes anything", async () => {
    expect((await ask({ jsonrpc: "2.0", id: 1, method: "tools/list" })).result.tools).toHaveLength(MCP_TOOLS.length);
    expect(MCP_TOOLS.filter((tool) => !tool.annotations.readOnlyHint).map((tool) => tool.name)).toEqual(["telya_pay", "telya_pay_link"]);
  });
  it.each(["telya_pay_link", "telya_request", "telya_prepare", "telya_pass", "telya_find", "telya_pay", "telya_payments"])("%s needs a real pass", async (name) => {
    run.mockClear();
    for (const token of [undefined, "bad", "telya_pass_AAAA"]) expect((await ask(call(name), token)).result.isError).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect((await ask(call(name), "good")).result).toMatchObject({ isError: false, content: [{ text: `ran ${name}` }] });
  });
  it("explains itself without a key", async () => expect((await ask(call("telya_about"))).result.isError).toBe(false));
  it("refuses what it doesn't understand", async () => {
    expect((await handle(post("{"))).status).toBe(400);
    expect((await handle(post([]))).status).toBe(400);
    expect((await handle(post("x".repeat(17_000)))).status).toBe(413);
    expect((await ask({ jsonrpc: "2.0", id: 1, method: "nope" })).error.code).toBe(-32601);
    expect((await ask(call("drain_wallet"), "good")).error.code).toBe(-32602);
    expect((await handle(new Request("https://telya.test/api/mcp"))).status).toBe(405);
    expect((await handle(post({ jsonrpc: "2.0", method: "notifications/initialized" }))).status).toBe(202);
  });
  it("never shows what went wrong inside", async () => {
    const broken = createMcpHandler({ relay, findPass: async () => pass, run: async () => { throw new Error("SECRET postgres://"); } });
    expect(JSON.stringify(await (await broken(post(call("telya_pay"), "good"))).json())).not.toContain("SECRET");
  });
});

it("round-trips a pass key and knows its agent", () => {
  const keypair = Keypair.random();
  const key = encodePassKey({ smartAccount: `C${"A".repeat(55)}`, ruleId: 5, secret: keypair.secret() });
  expect(decodePassKey(key)).toEqual({ smartAccount: `C${"A".repeat(55)}`, ruleId: 5, secret: keypair.secret(), agentAddress: keypair.publicKey() });
});

describe("links an agent can make", () => {
  it("recovers the same link for the same request, and only then", () => {
    const secret = Keypair.random().secret();
    expect(linkKey(secret, "lunch-001").secret()).toBe(linkKey(secret, "lunch-001").secret());
    expect(linkKey(secret, "lunch-002").secret()).not.toBe(linkKey(secret, "lunch-001").secret());
    expect(linkKey(Keypair.random().secret(), "lunch-001").secret()).not.toBe(linkKey(secret, "lunch-001").secret());
  });
  it("asks for money without moving any", () => {
    expect(requestLink("ada", { amount: "5" }).data?.url).toBe("https://telya.vercel.app/pay?to=ada&amount=5&on=stellar");
    for (const amount of ["", "-5", "0", "1e9"]) expect(requestLink("ada", { amount }).failed).toBe(true);
  });
  it("prepares only open routes, and never guesses a network", () => {
    expect(prepareLink({ to: "@ada", amount: "2", from: "base", on: "stellar" }).data).toMatchObject({ moved: false });
    for (const bad of [{ from: "stellar", on: "base" }, { from: "base" }, { on: "stellar" }, { from: "solana", on: "stellar" }]) expect(prepareLink({ to: "@ada", amount: "2", ...bad }).failed).toBe(true);
    expect(prepareLink({ to: `0x${"1".repeat(40)}`, amount: "2", from: "base", on: "stellar" }).failed).toBe(true);
  });
});
