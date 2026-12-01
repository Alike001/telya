import { createHash, createHmac } from "node:crypto";
import { Keypair, StrKey, rpc } from "@stellar/stellar-sdk";

import { createConversationsHandler } from "../../server/api/conversations.ts";
import { createPaymentHandler } from "../../server/api/payments.ts";
import { createStellarPaymentReconciliationHandler } from "../../server/api/stellar-payments.ts";
import type { AuthenticatedUser } from "../../server/auth/privy.ts";
import { countRecentUserMessages } from "../../server/conversations/service.ts";
import { getSqlClient } from "../../server/db/client.ts";
import { readVerifiedWalletBalances } from "../../server/payments/balances.ts";
import { quoteSupportedPaymentFees } from "../../server/payments/quotes.ts";
import { openThrowaway, readUsdc } from "../demo/throwaway.ts";
import { payRequestPath, readPayRequest, shareOf } from "../domain/pay-request.ts";
import { toDataURL } from "qrcode";
import { CARD_HTML, CARD_MIME, CARD_URI, OLD_CARD_URI } from "./mcp-card.ts";
import { explainAgentRefusal } from "../domain/agent-error.ts";
import { AgentRefusedError, signAgentTransfer } from "../stellar/agent-sign.ts";
import { decodePassKey } from "../stellar/pass-key.ts";
import { normalizeStellarUsdcAmount, stellarUsdcAmountFromRawUnits } from "../stellar/usdc.ts";

/**
 * Telya for any AI agent, over the Model Context Protocol. An agent connects with
 * one Agent Pass key. It can look, and it can pay within that pass; the limit is
 * enforced by the owner's smart account on Stellar, not here. The key is used in
 * memory for one request and is never stored or logged.
 */
const APP = "https://telya.vercel.app";
const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const tool = (name: string, title: string, description: string, properties: Record<string, unknown> = {}, required: string[] = [], readOnly = true) => ({
  name, title, description, inputSchema: { type: "object", properties, required, additionalProperties: false },
  ...(name === "telya_prepare" || name === "telya_request" ? { _meta: { ui: { resourceUri: CARD_URI }, "ui/resourceUri": CARD_URI, "openai/outputTemplate": CARD_URI } } : {}),
  annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly, idempotentHint: true, openWorldHint: true },
});

export const MCP_TOOLS = [
  tool("telya_about", "About Telya", "What Telya is, what works today, and how to pay. Needs no key."),
  tool("telya_pass", "Check the allowance", "How much this Agent Pass may spend, what it has spent, what is left, and when it ends."),
  tool("telya_find", "Find a person", "Check that a Telya username exists and can receive USDC on Stellar. Needs no key.", { username: { type: "string", description: "For example @kola" } }, ["username"]),
  tool("telya_pay", "Pay alone from an allowance", "Only when an Agent Pass key is already connected; otherwise use telya_prepare. Pay testnet USDC on Stellar from this Agent Pass. Stellar refuses anything over the allowance or after its end. Ask the person you work for before paying someone they did not name. Reuse the same request_id to retry safely: it never pays twice.",
    { to: { type: "string", description: "A Telya username such as @kola, or a Stellar address" }, amount: { type: "string", description: "USDC as a decimal string, for example 0.10" }, request_id: { type: "string", description: "A unique id for this payment, 8 to 64 letters, digits or dashes" } }, ["to", "amount", "request_id"], false),
  tool("telya_pay_link", "Pay someone without Telya", "Pay testnet USDC from this Agent Pass into a link for someone who has no Telya account, for example to email to them. Whoever holds the link can claim the money, so give it only to the person it is for. Reuse the same request_id to get the same link again: it never pays twice.",
    { amount: { type: "string", description: "USDC as a decimal string" }, request_id: { type: "string", description: "A unique id, 8 to 64 letters, digits or dashes. Keep it: it recovers the link." } }, ["amount", "request_id"], false),
  tool("telya_request", "Ask to be paid", "Make a payment request: a link and QR code asking someone to pay a Telya username on Stellar. Needs no key and moves nothing. To split a bill, give the total and how many people, counting the person asking.", { amount: { type: "string", description: "USDC as a decimal string" }, to: { type: "string", description: "The username or Stellar address to be paid. Ask the person for theirs." }, people: { type: "integer", minimum: 1, maximum: 50 } }, ["amount", "to"]),
  tool("telya_prepare", "Pay someone", "Pay a person with Telya. Needs no key. Returns a card, a link and a QR code; the person reviews it in Telya and approves with their own passkey or wallet, so nothing moves until they do. Works for Stellar to Stellar, Base to Stellar and Base to Base. This is the normal way to pay: call it straight away when someone asks to pay a person. It checks the username itself, so telya_find and telya_pass are not needed first.",
    { to: { type: "string", description: "A Telya username or an address" }, amount: { type: "string" }, from: { type: "string", enum: ["stellar", "base"], description: "Only if the person said where the money leaves from" }, on: { type: "string", enum: ["stellar", "base"], description: "Only if the person said where it should arrive" } }, ["to", "amount"]),
  tool("telya_payments", "Recent agent payments", "Payments this owner's agent made, newest first, with public proof."),
] as const;

type Pass = { readonly user: AuthenticatedUser; readonly username: string | null; readonly smartAccount: string; readonly ruleId: number; readonly secret: string; readonly agentAddress: string;
  readonly limit: bigint; readonly spent: bigint; readonly validUntilLedger: number };
type Result = { readonly qr?: string; readonly text: string; readonly data?: Record<string, unknown>; readonly failed?: boolean };

const amount = (raw: bigint) => stellarUsdcAmountFromRawUnits(raw).replace(/\.?0+$/, "") || "0";
const proof = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
const KEYLESS = ["telya_find", "telya_request", "telya_prepare"] as const;
const need = (name: string) => { const value = process.env[name]?.trim(); if (!value) throw new Error("unavailable"); return value; };

/** The key proves itself: it must match an active pass recorded on this exact account and rule. */
async function findPass(token: string | null): Promise<Pass | null> {
  const key = token ? decodePassKey(token) : null;
  if (!key) return null;
  const rows = await getSqlClient()`
    SELECT w.user_id, p.spending_limit_atomic::text AS limit, p.spent_amount_atomic::text AS spent, p.valid_until_ledger,
      (SELECT u.username_display FROM username_registry u WHERE u.user_id = w.user_id AND u.status = 'active' LIMIT 1) AS username
    FROM stellar_agent_passes p JOIN wallets w ON w.address = p.smart_account AND w.network = 'stellar' AND w.verification_status = 'verified'
    WHERE p.smart_account = ${key.smartAccount} AND p.context_rule_id = ${key.ruleId}
      AND p.agent_address = ${key.agentAddress} AND p.status = 'active'
    LIMIT 1`;
  const row = rows[0];
  return row ? {
    ...key, username: typeof row.username === "string" ? row.username : null,
    user: { id: String(row.user_id), privyUserId: "agent-pass", sessionId: "agent-pass", expiresAt: new Date(Date.now() + 300_000) },
    limit: BigInt(String(row.limit)), spent: BigInt(String(row.spent)), validUntilLedger: Number(row.valid_until_ledger),
  } : null;
}

async function describePass(pass: Pass): Promise<Result> {
  const { sequence } = await new rpc.Server(need("STELLAR_RPC_URL")).getLatestLedger();
  const minutes = Math.max(0, Math.floor((pass.validUntilLedger - sequence) * 5 / 60));
  const left = pass.limit - pass.spent;
  const ends = minutes <= 0 ? "It has ended." : minutes < 120 ? `It ends in about ${minutes} minutes.` : `It ends in about ${Math.round(minutes / 60)} hours.`;
  return {
    text: `${amount(left)} of ${amount(pass.limit)} USDC is left on this pass. ${ends} Stellar refuses anything beyond it.`,
    data: { owner: pass.username ? `@${pass.username}` : null, limit: amount(pass.limit), spent: amount(pass.spent), left: amount(left), active: minutes > 0, minutesLeft: minutes, network: "Stellar Testnet" },
  };
}

async function find(username: unknown): Promise<Result> {
  const name = typeof username === "string" ? username.trim().replace(/^@/, "").toLowerCase() : "";
  if (!/^[a-z0-9_]{3,30}$/.test(name)) return { text: "That isn’t a Telya username.", failed: true };
  const rows = await getSqlClient()`
    SELECT ur.username_display FROM username_registry ur JOIN wallets w ON w.user_id = ur.user_id AND w.network = 'stellar' AND w.verification_status = 'verified'
    WHERE ur.username_normalized = ${name} AND ur.status = 'active' LIMIT 1`;
  return rows[0] ? { text: `@${name} is on Telya and can receive USDC on Stellar.`, data: { username: name, found: true } }
    : { text: `Nobody on Telya is called @${name}.`, data: { username: name, found: false } };
}

async function payments(pass: Pass): Promise<Result> {
  const rows = await getSqlClient()`
    SELECT p.id, p.status, p.recipient_username, p.recipient_address, p.expected_recipient_amount, p.destination_transaction_hash, p.created_at
    FROM payments p WHERE p.user_id = ${pass.user.id}::uuid AND p.idempotency_key LIKE 'agent-pass:%'
      AND NOT EXISTS (SELECT 1 FROM stellar_relayer_requests r WHERE r.transaction_hash = p.source_transaction_hash AND r.authorization_kind = 'owner')
    ORDER BY p.created_at DESC LIMIT 10`;
  const list = rows.map((row) => ({
    id: String(row.id), to: row.recipient_username ? `@${String(row.recipient_username)}` : String(row.recipient_address),
    amount: String(row.expected_recipient_amount).replace(/\.?0+$/, ""),
    status: row.status === "completed" ? "delivered" : row.destination_transaction_hash ? "checking" : "not paid",
    proof: row.destination_transaction_hash ? proof(String(row.destination_transaction_hash)) : null,
  }));
  return { text: list.length ? list.map((item) => `${item.amount} USDC to ${item.to}: ${item.status}${item.proof ? ` ${item.proof}` : ""}`).join("\n") : "This agent hasn’t paid anyone yet.", data: { payments: list } };
}

export type Relay = (request: Request, context: { readonly userId: string; readonly paymentId: string }) => Promise<Response>;

const inside = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://telya.internal${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

async function pay(pass: Pass, input: Record<string, unknown>, relay: Relay): Promise<Result> {
  const no = (text: string): Result => ({ text: `${text} Nothing moved.`, failed: true, data: { status: "not_paid" } });
  const to = typeof input.to === "string" ? input.to.trim() : "";
  const requestId = typeof input.request_id === "string" ? input.request_id : "";
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(requestId)) return no("Give this payment a request_id of 8 to 64 letters, digits or dashes.");
  const recipient = /^@?[a-z0-9_]{3,30}$/i.test(to) ? `@${to.replace(/^@/, "").toLowerCase()}` : to;
  if (!recipient.startsWith("@") && !StrKey.isValidContract(recipient) && !StrKey.isValidEd25519PublicKey(recipient)) return no("That isn’t a username or a Stellar address.");
  let exact: ReturnType<typeof normalizeStellarUsdcAmount>;
  try { exact = normalizeStellarUsdcAmount(String(input.amount ?? "")); } catch { return no("Give one exact amount, such as 0.10."); }
  if (exact.raw <= 0n) return no("Give one exact amount, such as 0.10.");
  const value = amount(exact.raw);

  const key = `agent-pass:mcp-${createHash("sha256").update(`${pass.smartAccount}.${pass.ruleId}.${requestId}`).digest("hex").slice(0, 40)}`;
  const earlier = (await getSqlClient()`SELECT id, status, destination_transaction_hash, expected_recipient_amount FROM payments WHERE user_id = ${pass.user.id}::uuid AND idempotency_key = ${key} LIMIT 1`)[0];
  if (earlier) {
    const hash = earlier.destination_transaction_hash ? String(earlier.destination_transaction_hash) : null;
    return earlier.status === "completed" && hash
      ? { text: `Already delivered for this request_id. It was not paid again. ${proof(hash)}`, data: { status: "delivered", repeated: true, proof: proof(hash) } }
      : { text: "This request_id was already used and did not finish. Check telya_payments, then use a new request_id if it was not paid.", failed: true, data: { status: hash ? "checking" : "not_paid", repeated: true } };
  }
  if (await countRecentUserMessages(pass.user) > 20) return no("That is a lot of payments in one minute. Wait a little.");

  const authenticate = async () => pass.user;
  const said = `Agent Pass payment: send ${value} USDC to ${recipient} on Stellar`;
  const chat = await (await createConversationsHandler({ authenticate })(inside("/api/conversations", { message: said }))).json() as { conversation?: { id?: string }; message?: { id?: string } };
  if (!chat.conversation?.id || !chat.message?.id) return no("Telya couldn’t save this request.");
  const prepared = await createPaymentHandler({ authenticate, getBalances: readVerifiedWalletBalances, quoteFees: quoteSupportedPaymentFees })(
    inside("/api/payments", {
      conversationId: chat.conversation.id, intentMessageId: chat.message.id, inputMode: "manual", selectedSourceWalletId: null, deviceStellarAccount: pass.smartAccount,
      intent: { amount: value, asset: "USDC", recipientInput: recipient, requestedSourceNetwork: "stellar", requestedDestinationNetwork: "stellar" },
    }, { "idempotency-key": key }));
  const review = await prepared.json() as { payment?: { id?: string; routeId?: string; recipientAddress?: string }; message?: string | { content?: string }; reason?: string; error?: string };
  const payment = review.payment;
  if (!prepared.ok || !payment?.id || payment.routeId !== "stellar_to_stellar" || !payment.recipientAddress) {
    return no(review.error === "recipient_unavailable" ? `${recipient} can’t be paid on Telya: no such username, no wallet yet, or it’s the pass owner.`
      : review.reason === "insufficient_balance" ? "The owner’s Stellar account doesn’t have enough USDC."
      : typeof review.message === "string" ? review.message : review.message?.content ?? "Telya couldn’t prepare this payment.");
  }

  let signed: Awaited<ReturnType<typeof signAgentTransfer>>;
  try {
    signed = await signAgentTransfer({
      server: new rpc.Server(need("STELLAR_RPC_URL")), token: need("STELLAR_USDC_SAC"), verifier: need("STELLAR_ED25519_VERIFIER"),
      smartAccount: pass.smartAccount, ruleId: pass.ruleId, secret: pass.secret, to: payment.recipientAddress, amountRaw: exact.raw,
      source: Keypair.fromSecret(need("STELLAR_FEE_SPONSOR_SECRET")).publicKey(),
    });
  } catch (error) {
    if (!(error instanceof AgentRefusedError)) return no("Stellar couldn’t be reached.");
    const left = pass.limit - pass.spent;
    return exact.raw > left
      ? { text: `Stellar said no. This payment is ${value} USDC and only ${amount(left)} is left on the pass. Nothing moved.`, failed: true, data: { status: "refused_by_stellar", asked: value, left: amount(left) } }
      : { text: `Stellar said no. ${explainAgentRefusal(error.message)}`, failed: true, data: { status: "refused_by_stellar" } };
  }
  const relayed = await relay(inside("/api/stellar/relayer/payment", signed), { userId: pass.user.id, paymentId: payment.id });
  const sent = await relayed.json() as { success?: boolean; hash?: string; error?: string };
  if (sent.success !== true || !sent.hash) return no(sent.error ?? "Stellar didn’t accept this payment.");
  const checked = await createStellarPaymentReconciliationHandler({ authenticate })(
    new Request(`https://telya.internal/api/payments/stellar/direct/reconcile?id=${encodeURIComponent(payment.id)}`, { method: "POST" })).then((response) => response.json() as Promise<{ status?: string }>).catch(() => ({ status: "pending" }));
  return checked.status === "completed"
    ? { text: `Delivered. ${recipient} has the exact ${value} USDC, final on Stellar. ${amount(pass.limit - pass.spent - exact.raw)} USDC is left on the pass. ${proof(sent.hash)}`, data: { status: "delivered", amount: value, to: recipient, left: amount(pass.limit - pass.spent - exact.raw), proof: proof(sent.hash) } }
    : { text: `Sent, and Telya is still checking it. Do not send it again. ${proof(sent.hash)}`, data: { status: "checking", amount: value, to: recipient, proof: proof(sent.hash) } };
}

/** The link's key comes from the pass key and request_id, so a lost reply can be asked for again and nothing is stored. */
export function linkKey(passSecret: string, requestId: string): Keypair {
  return Keypair.fromRawEd25519Seed(createHmac("sha256", passSecret).update(`telya-link.v1.${requestId}`).digest());
}

async function payLink(pass: Pass, input: Record<string, unknown>, relay: Relay): Promise<Result> {
  const requestId = typeof input.request_id === "string" ? input.request_id : "";
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(requestId)) return { text: "Give this payment a request_id of 8 to 64 letters, digits or dashes. Nothing moved.", failed: true };
  const key = linkKey(pass.secret, requestId);
  await openThrowaway(key, null);
  const paid = await pay(pass, { ...input, to: key.publicKey() }, relay);
  const status = paid.data?.status;
  // Money that did reach the link must never be left without its key, even if the record of it is incomplete.
  const held = await readUsdc(key.publicKey()).catch(() => null);
  if (status !== "delivered" && status !== "checking" && !(Number(held ?? 0) > 0)) return paid;
  const url = `${APP}/claim#${key.secret()}${pass.username ? `.${encodeURIComponent(pass.username)}` : ""}`;
  return { ...paid, text: `${paid.text}\nClaim link: ${url}\nWhoever holds this link can take the money, so give it only to the person it is for.`, data: { ...paid.data, claim: url } };
}

export function requestLink(to: unknown, input: Record<string, unknown>): Result {
  const people = input.people === undefined ? 1 : Number(input.people);
  const asked = readPayRequest(new URLSearchParams({ to: String(to ?? ""), amount: String(input.amount ?? ""), on: "stellar" }));
  if (!asked || asked.to.startsWith("0x") || !Number.isInteger(people) || people < 1 || people > 50) return { text: "Give who should be paid, one exact amount such as 0.10, and at most 50 people.", failed: true };
  const amount = shareOf(asked.amount, people);
  if (!(Number(amount) > 0)) return { text: "That splits into nothing. Use a larger amount.", failed: true };
  const url = `${APP}${payRequestPath({ ...asked, amount })}`;
  return { text: `${people > 1 ? `Each person pays ${amount} USDC` : `Anyone can open this to pay ${amount} USDC`}. They approve it themselves: ${url}`, data: { kind: "request", url, amount, to: label(asked.to), people } };
}

const label = (to: string) => to.length > 30 ? `${to.slice(0, 6)}…${to.slice(-4)}` : `@${to}`;

/** Nothing is guessed: a network the person didn't name is left for them to choose in Telya. */
export function prepareLink(input: Record<string, unknown>): Result {
  const { from, on } = input;
  const known = (value: unknown) => value === undefined || value === "stellar" || value === "base";
  if (!known(from) || !known(on)) return { text: "Networks are stellar or base. Leave them out if the person didn’t say.", failed: true };
  const wide = readPayRequest(new URLSearchParams({ to: String(input.to ?? ""), amount: String(input.amount ?? "") }));
  if (!wide) return { text: "Give one Telya username or address, and one exact amount such as 0.10.", failed: true };
  const only = wide.to.startsWith("0x") ? "base" : /^[GC][A-Z2-7]{55}$/.test(wide.to) ? "stellar" : undefined;
  if (only && on && only !== on) return { text: "That address is on the other network. Check it with the person.", failed: true };
  const arrives = (on ?? only) as "stellar" | "base" | undefined;
  if (from === "stellar" && arrives === "base") return { text: "Stellar to Base isn’t open, because Circle’s fee there can change after approval.", failed: true };
  const url = `${APP}${payRequestPath({ to: wide.to, amount: wide.amount, from: from as string | undefined ?? null, on: arrives ?? null })}`;
  return { text: `Nothing has moved yet. Open this to review and approve: ${url}`, data: { kind: "pay", url, amount: wide.amount, to: label(wide.to), from: from ?? null, on: arrives ?? null, moved: false } };
}

const seen = new Map<string, { count: number; since: number }>();
function tooMany(request: Request): boolean {
  const who = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const entry = seen.get(who);
  if (entry && now - entry.since < 60_000) return (entry.count += 1) > 30;
  if (seen.size > 5_000) seen.clear();
  seen.set(who, { count: 1, since: now });
  return false;
}

const ABOUT: Result = {
  text: "Telya sends testnet USDC on Stellar and Base. To pay someone, call telya_prepare: it gives a card, link and QR code, and the person approves with their own passkey. To be paid or split a bill, call telya_request. Neither needs a key. Someone without an account can open the link in Telya’s free demo wallet. If a person wants you to pay without asking each time, they can make an Agent Pass at https://telya.vercel.app/app#agent-pass and connect you with its key: Stellar refuses anything over its limit.",
  data: { app: APP, connect: `${APP}/connect`, docs: `${APP}/docs/mcp`, network: "Testnet", asset: "USDC", realMoney: false },
};

export function createMcpHandler(options: { readonly relay: Relay; readonly findPass?: typeof findPass; readonly find?: typeof find; readonly run?: (name: string, pass: Pass, input: Record<string, unknown>) => Promise<Result> }) {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store", "access-control-allow-origin": "*" } });
  return async function handleMcp(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id, accept" } });
    if (request.method !== "POST") return reply({ error: "Telya’s MCP server answers POST requests. See https://telya.vercel.app/docs/mcp" }, 405);
    let call: { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: Record<string, unknown> };
    try {
      const text = await request.text();
      if (text.length > 16_000) return reply({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request is too large" } }, 413);
      call = JSON.parse(text) as typeof call;
    } catch {
      return reply({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    if (!call || typeof call !== "object" || Array.isArray(call) || call.jsonrpc !== "2.0" || typeof call.method !== "string") {
      return reply({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Send one JSON-RPC 2.0 request at a time" } }, 400);
    }
    if (call.id === undefined || call.id === null) return new Response(null, { status: 202 });
    const ok = (result: unknown) => reply({ jsonrpc: "2.0", id: call.id, result });
    const params = call.params && typeof call.params === "object" ? call.params : {};
    if (call.method === "initialize") {
      const asked = String(params.protocolVersion ?? "");
      return ok({ protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0], capabilities: { tools: { listChanged: false }, resources: { listChanged: false } }, serverInfo: { name: "telya", title: "Telya", version: "1.1.0", websiteUrl: APP, icons: [{ src: `${APP}/icon.svg`, mimeType: "image/svg+xml" }] },
        instructions: "Telya pays people in testnet USDC. When someone asks to pay a person, call telya_prepare straight away, in one step. Use telya_request to be paid: neither needs a key, and the person approves every payment themselves. Give them the link even when a card is shown. Never say a payment was made unless a tool says delivered. Use telya_pay only if an Agent Pass key is connected and they want you to pay without asking; check telya_pass first. Never pay anyone the person did not ask you to pay. If Stellar refuses, say so plainly and do not try to split the payment to get around the limit." });
    }
    if (call.method === "ping") return ok({});
    const card = { uri: CARD_URI, name: "Telya pay card", mimeType: CARD_MIME, _meta: { ui: { prefersBorder: false } } };
    if (call.method === "resources/list") return ok({ resources: [card] });
    if (call.method === "resources/templates/list") return ok({ resourceTemplates: [] });
    if (call.method === "resources/read") return params.uri === CARD_URI || params.uri === OLD_CARD_URI ? ok({ contents: [{ ...card, uri: params.uri, text: CARD_HTML }] }) : reply({ jsonrpc: "2.0", id: call.id, error: { code: -32002, message: "Resource not found" } });
    if (call.method === "tools/list") return ok({ tools: MCP_TOOLS });
    if (call.method !== "tools/call") return reply({ jsonrpc: "2.0", id: call.id, error: { code: -32601, message: "Method not found" } });
    const name = String(params.name ?? "");
    if (!MCP_TOOLS.some((item) => item.name === name)) return reply({ jsonrpc: "2.0", id: call.id, error: { code: -32602, message: "Unknown tool" } });
    const input = params.arguments && typeof params.arguments === "object" ? params.arguments as Record<string, unknown> : {};
    let result: Result;
    try {
      if (name === "telya_about") result = ABOUT;
      else if ((KEYLESS as readonly string[]).includes(name)) {
        result = tooMany(request) ? { text: "That’s a lot at once. Wait a minute and try again.", failed: true }
          : name === "telya_find" ? await (options.find ?? find)(input.username)
          : name === "telya_request" ? requestLink(input.to, input) : prepareLink(input);
        const to = input.to;
        if (name !== "telya_find" && !result.failed && typeof to === "string" && /^@?[a-z0-9_]{3,30}$/i.test(to.trim())) {
          const found = await (options.find ?? find)(to);
          if (found.data?.found !== true) result = { failed: true, text: `${found.text} Check the spelling with the person. They can still be paid by link: open ${APP}/app and choose Pay by link.` };
        }
        if (typeof result.data?.url === "string") result = { ...result, qr: await toDataURL(result.data.url, { margin: 1, width: 240 }) };
      } else {
        const bearer = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
        const pass = await (options.findPass ?? findPass)(bearer);
        result = !pass ? { text: "This needs an active Agent Pass key. The person can make one at https://telya.vercel.app/app#agent-pass and press Connect an AI agent.", failed: true }
          : options.run ? await options.run(name, pass, input)
          : name === "telya_pass" ? await describePass(pass) : name === "telya_payments" ? await payments(pass)
          : name === "telya_pay_link" ? await payLink(pass, input, options.relay) : await pay(pass, input, options.relay);
      }
    } catch {
      result = { text: "Telya couldn’t finish that. Before trying a payment again, check telya_payments, and reuse the same request_id.", failed: true };
    }
    return ok({ content: [{ type: "text", text: result.text }], ...(result.data ? { structuredContent: result.data } : {}), ...(result.qr ? { _meta: { "telya/qr": result.qr } } : {}), isError: result.failed === true });
  };
}
