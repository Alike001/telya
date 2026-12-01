import { rpc } from "@stellar/stellar-sdk";

import {
  BaseEvmError,
  BASE_SEPOLIA_CHAIN_ID,
  BASE_SEPOLIA_TOKEN_MESSENGER,
  BASE_SEPOLIA_USDC,
  CCTP_STELLAR_DOMAIN,
  baseEvmConfigFromEnvironment,
  createBaseRpc,
  encodeCctpForwarderHookData,
  normalizeBaseUsdcAmount,
} from "../../src/base/evm.ts";
import { approvedSibling } from "../payments/received.ts";
import { checkUnrecordedBaseTransfer, RESUME_MESSAGES } from "../../src/server/base-resume.ts";
import { FAST_FEE_HEADROOM } from "../../src/domain/circle-fast.ts";
import type { DecimalAmount } from "../../src/domain/contracts.ts";
import { CircleCctpError } from "../../src/base/circle.ts";
import { BaseCctpPersistenceError } from "../../src/server/base-cctp.ts";
import {
  reconcileBaseDirectPayment,
  authorizeBaseCctpOperation,
  authorizeBaseDirectOperation,
  reconcileBaseToStellarCctp,
  prepareStellarToBaseCctpDestination,
  reconcileStellarToBaseDestination,
  recordStellarToBaseDestinationSubmitted,
} from "../../src/server/base-cctp.ts";
import {
  stellarCctpConfigFromEnvironment,
  stellarContractToBytes32,
} from "../../src/stellar/cctp.ts";
import {
  PaymentConflictError,
  PaymentInputError,
  PaymentNotFoundError,
  PaymentProviderUnavailableError,
  getPaymentWithEvents,
} from "../payments/service.ts";
import {
  createAuthenticatedHandler,
  isRecord,
  jsonResponse,
  readJson,
} from "./http.ts";
import type { AuthenticateRequest } from "./http.ts";
import { authenticateRequest } from "../auth/privy.ts";

function paymentId(request: Request): string {
  return new URL(request.url).searchParams.get("id") ?? "";
}

export function parseTransactionHash(value: unknown, base: boolean): string | null {
  if (typeof value !== "string") return null;
  const pattern = base ? /^0x[0-9a-fA-F]{64}$/ : /^(?:0x)?[0-9a-fA-F]{64}$/;
  if (!pattern.test(value)) return null;
  const normalized = value.toLowerCase();
  return base ? normalized : normalized.replace(/^0x/, "");
}

function mapBasePaymentError(error: unknown): Response | null {
  if (error instanceof PaymentNotFoundError) return jsonResponse({ error: "payment_not_found" }, 404);
  if (error instanceof PaymentInputError) return jsonResponse({ error: "invalid_payment" }, 400);
  if (error instanceof PaymentConflictError || error instanceof BaseCctpPersistenceError) {
    return jsonResponse({ error: "payment_state_conflict" }, 409);
  }
  if (error instanceof CircleCctpError || error instanceof PaymentProviderUnavailableError) {
    return jsonResponse({ error: "payment_provider_unavailable" }, 503);
  }
  if (error instanceof BaseEvmError) {
    if (["INVALID_ADDRESS", "INVALID_AMOUNT", "WRONG_NETWORK", "TRANSACTION_MISMATCH"].includes(error.code)) {
      return jsonResponse({ error: "invalid_base_transaction" }, 400);
    }
    return jsonResponse({ error: "base_chain_unavailable" }, 503);
  }
  return null;
}

export interface TrustedCctpBurnIntent {
  readonly burnAmount: DecimalAmount;
  readonly maxFee: DecimalAmount;
}

function parseFeeRows(value: unknown): readonly Record<string, unknown>[] {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return [];
    }
  }
  return Array.isArray(parsed)
    ? parsed.filter((fee): fee is Record<string, unknown> => isRecord(fee))
    : [];
}

function decimalToUnits(amount: string, decimals: number): bigint {
  const value = amount.trim();
  const match = /^(0|[1-9]\d*)(?:\.(\d+))?$/.exec(value);
  if (!match) throw new PaymentInputError("CCTP amount is not representable on its source network");
  const whole = match[1]!;
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  if (fraction.length > decimals) {
    throw new PaymentInputError("CCTP amount is not representable on its source network");
  }
  return BigInt(whole!) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, "0") || "0");
}

function unitsToDecimal(amount: bigint, decimals: number): string {
  const scale = 10n ** BigInt(decimals);
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/** Build burn values from the reviewed payment and server-quoted USDC provider fee. */
export function trustedCctpBurnIntent(payment: Record<string, unknown>): TrustedCctpBurnIntent {
  const routeId = payment.route_id;
  const sourceNetwork = payment.source_network;
  if (
    (routeId !== "base_to_stellar" && routeId !== "stellar_to_base") ||
    (sourceNetwork !== "base" && sourceNetwork !== "stellar") ||
    typeof payment.expected_recipient_amount !== "string" && typeof payment.expected_recipient_amount !== "number"
  ) throw new PaymentInputError("Payment is not a Circle CCTP route");
  const decimals = sourceNetwork === "base" ? 6 : 7;
  const expected = decimalToUnits(String(payment.expected_recipient_amount), decimals);
  const providerFee = parseFeeRows(payment.fees)
    .filter((fee) => fee.kind === "provider" && fee.asset === "USDC" && fee.payer === "sender")
    .reduce((sum, fee) => {
      if (typeof fee.amount !== "string") throw new PaymentInputError("Stored Circle fee quote is invalid");
      return sum + decimalToUnits(fee.amount, decimals);
    }, 0n);
  const burnAmount = expected + providerFee;
  if (burnAmount <= providerFee || providerFee < 0n) {
    throw new PaymentInputError("Stored Circle fee quote does not produce a valid burn amount");
  }
  if (sourceNetwork === "base") {
    normalizeBaseUsdcAmount(unitsToDecimal(burnAmount, decimals));
  }
  return {
    burnAmount: unitsToDecimal(burnAmount, decimals),
    maxFee: unitsToDecimal(sourceNetwork === "base" && providerFee > 0n ? providerFee + FAST_FEE_HEADROOM : providerFee, decimals),
  };
}

type CheckTransfer = typeof checkUnrecordedBaseTransfer;

/** First approval passes through. Asking again requires proof that nothing already left. */
async function blockUnsafeReapproval(
  payment: Record<string, unknown>,
  amount: string,
  check: CheckTransfer = checkUnrecordedBaseTransfer,
  declined = false,
): Promise<Response | null> {
  if (payment.status !== "authorized") return null;
  const events: unknown = typeof payment.events === "string" ? JSON.parse(payment.events) : payment.events;
  const authorized = (Array.isArray(events) ? events : []).find((event) => isRecord(event) && event.stage === "authorization");
  const at = isRecord(authorized) ? Date.parse(String(authorized.occurredAt)) : Number.NaN;
  if (typeof payment.source_address !== "string") return jsonResponse({ error: "payment_state_conflict" }, 409);
  let result: Awaited<ReturnType<CheckTransfer>>;
  try {
    result = await check({
      rpc: createBaseRpc(baseEvmConfigFromEnvironment()),
      sender: payment.source_address,
      recipient: payment.route_id === "base_to_base" ? String(payment.recipient_address) : null,
      amount: unitsToDecimal(decimalToUnits(amount, 6), 6),
      authorizedAt: at,
      // The wallet reported an explicit refusal. The search for a matching transfer still runs.
      ...(declined ? { declined: true } : {}),
      ...(Number.isFinite(Date.parse(String(payment.updated_at))) ? { lastAuthorizedAt: Date.parse(String(payment.updated_at)) } : {}),
    });
  } catch {
    return jsonResponse({ error: "base_chain_unavailable", message: RESUME_MESSAGES.unavailable }, 503);
  }
  if (result.status === "clear") return null;
  return jsonResponse({
    error: result.status === "found" ? "already_submitted" : `resume_${result.status}`,
    message: RESUME_MESSAGES[result.status],
    ...(result.status === "found" ? { transactionHash: result.transactionHash } : {}),
  }, 409);
}

export function createBaseDirectPaymentHandler(options: { authenticate?: AuthenticateRequest; checkTransfer?: CheckTransfer } = {}) {
  return createAuthenticatedHandler(
    options.authenticate ?? authenticateRequest,
    async (request, user) => {
      if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);
      const id = paymentId(request);
      const payment = await getPaymentWithEvents(user, id);
      if (payment.route_id !== "base_to_base") return jsonResponse({ error: "unsupported_payment_route" }, 409);
      const body = await readJson(request, 2_048);
      const transactionHash = isRecord(body) ? parseTransactionHash(body.transactionHash, true) : null;
      if (!transactionHash) {
        if (!isRecord(body) || Object.keys(body).length !== 0) {
          return jsonResponse({ error: "invalid_transaction_hash" }, 400);
        }
        const blocked = await blockUnsafeReapproval(payment, String(payment.expected_recipient_amount), options.checkTransfer, request.headers.get("x-wallet-declined") === "1");
        if (blocked) return blocked;
        const intent = await authorizeBaseDirectOperation({ paymentId: id });
        return jsonResponse({
          paymentId: id,
          status: "authorization_ready",
          transaction: {
            chainId: BASE_SEPOLIA_CHAIN_ID,
            sender: intent.sourceAddress,
            token: BASE_SEPOLIA_USDC,
            recipient: intent.recipientAddress,
            amount: intent.amount,
          },
        });
      }
      const config = baseEvmConfigFromEnvironment();
      const result = await reconcileBaseDirectPayment({
        paymentId: id,
        transactionHash,
        rpc: createBaseRpc(config),
      });
      return jsonResponse(result, result.status === "pending" ? 202 : 200);
    },
    mapBasePaymentError,
  );
}

/** Reserve trusted source amount and Circle fee only after the owner confirmed the payment. */
export function createBaseCctpAuthorizationHandler(options: { authenticate?: AuthenticateRequest; checkTransfer?: CheckTransfer; sibling?: typeof approvedSibling } = {}) {
  return createAuthenticatedHandler(
    options.authenticate ?? authenticateRequest,
    async (request, user) => {
      if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);
      const id = paymentId(request);
      const payment = await getPaymentWithEvents(user, id);
      if (!["awaiting_confirmation", "authorized"].includes(String(payment.status))) {
        return jsonResponse({ error: "payment_not_authorized" }, 409);
      }
      const intent = trustedCctpBurnIntent(payment);
      const stellar = stellarCctpConfigFromEnvironment();
      if (typeof payment.recipient_address !== "string") {
        throw new PaymentInputError("Stellar CCTP recipient is missing from the reviewed payment");
      }
      encodeCctpForwarderHookData(payment.recipient_address);
      const forwarder = stellarContractToBytes32(stellar.forwarder);
      const blocked = await blockUnsafeReapproval(payment, intent.burnAmount, options.checkTransfer, request.headers.get("x-wallet-declined") === "1");
      if (blocked) return blocked;
      // The same request priced at the other speed. If that one left, or may have, this one must not.
      const sibling = await (options.sibling ?? approvedSibling)(id);
      if (sibling?.moved) {
        return jsonResponse({ error: "request_already_paid", message: "You already sent this one at the other speed. See it in Activity. Nothing new was sent." }, 409);
      }
      if (sibling?.authorized) {
        const other = await getPaymentWithEvents(user, sibling.id);
        const unsafe = await blockUnsafeReapproval(other, trustedCctpBurnIntent(other).burnAmount, options.checkTransfer, request.headers.get("x-wallet-declined") === "1");
        if (unsafe) {
          const reason = await unsafe.json() as { message?: unknown };
          return jsonResponse({ error: "request_already_approved", message: reason.message }, unsafe.status);
        }
      }
      const operation = await authorizeBaseCctpOperation({ paymentId: id, ...intent });
      return jsonResponse({
        paymentId: id,
        status: "authorization_ready",
        transaction: {
          chainId: BASE_SEPOLIA_CHAIN_ID,
          sender: operation.sourceAddress,
          token: BASE_SEPOLIA_USDC,
          tokenMessenger: BASE_SEPOLIA_TOKEN_MESSENGER,
          burnAmount: intent.burnAmount,
          maxFee: intent.maxFee,
          destinationDomain: CCTP_STELLAR_DOMAIN,
          mintRecipient: forwarder,
          destinationCaller: forwarder,
          forwardRecipient: payment.recipient_address,
        },
      }, 200);
    },
    mapBasePaymentError,
  );
}

export function createBaseCctpSourceHandler(options: { authenticate?: AuthenticateRequest } = {}) {
  return createAuthenticatedHandler(
    options.authenticate ?? authenticateRequest,
    async (request, user) => {
      if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);
      const id = paymentId(request);
      const payment = await getPaymentWithEvents(user, id);
      const body = await readJson(request, 2_048);
      if (!isRecord(body)) return jsonResponse({ error: "invalid_request" }, 400);
      if (payment.route_id === "base_to_stellar") {
        const txHash = parseTransactionHash(body.sourceTransactionHash, true);
        if (!txHash) return jsonResponse({ error: "invalid_transaction_hash" }, 400);
        const config = baseEvmConfigFromEnvironment();
        const result = await reconcileBaseToStellarCctp({
          paymentId: id,
          sourceTransactionHash: txHash,
          rpc: createBaseRpc(config),
        });
        return jsonResponse(result, result.status === "pending" || result.status === "in_progress" ? 202 : 200);
      }
      if (payment.route_id === "stellar_to_base") {
        const txHash = parseTransactionHash(
          body.sourceTransactionHash ?? payment.source_transaction_hash,
          false,
        );
        if (!txHash) return jsonResponse({ error: "invalid_transaction_hash" }, 400);
        const config = stellarCctpConfigFromEnvironment();
        const baseConfig = baseEvmConfigFromEnvironment();
        const result = await prepareStellarToBaseCctpDestination({
          paymentId: id,
          stellarSourceTransactionHash: txHash,
          stellarRpc: new rpc.Server(config.rpcUrl),
          baseRpc: createBaseRpc(baseConfig),
        });
        return jsonResponse(result, result.status === "pending" || result.status === "in_progress" ? 202 : 200);
      }
      return jsonResponse({ error: "unsupported_payment_route" }, 409);
    },
    mapBasePaymentError,
  );
}

export function createBaseCctpDestinationHandler(options: { authenticate?: AuthenticateRequest } = {}) {
  return createAuthenticatedHandler(
    options.authenticate ?? authenticateRequest,
    async (request, user) => {
      if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);
      const id = paymentId(request);
      const payment = await getPaymentWithEvents(user, id);
      if (payment.route_id !== "stellar_to_base") return jsonResponse({ error: "unsupported_payment_route" }, 409);
      const body = await readJson(request, 2_048);
      const transactionHash = isRecord(body) ? parseTransactionHash(body.transactionHash, true) : null;
      if (!transactionHash) return jsonResponse({ error: "invalid_transaction_hash" }, 400);
      const config = baseEvmConfigFromEnvironment();
      const baseRpc = createBaseRpc(config);
      await recordStellarToBaseDestinationSubmitted({
        paymentId: id,
        destinationTransactionHash: transactionHash,
        rpc: baseRpc,
      });
      const result = await reconcileStellarToBaseDestination({
        paymentId: id,
        destinationTransactionHash: transactionHash,
        rpc: baseRpc,
      });
      return jsonResponse(result, result.status === "pending" ? 202 : 200);
    },
    mapBasePaymentError,
  );
}
