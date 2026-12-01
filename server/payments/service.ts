import { readNetworkInstruction, readPaymentAmount } from "../../src/domain/payment-text.ts";
import type { AuthenticatedUser } from "../auth/privy.ts";
import type { Fee, Network } from "../../src/domain/contracts.ts";
import { getSqlClient } from "../db/client.ts";
import type { RouteResult, VerifiedSourceWallet } from "./routing.ts";

export type FeeQuoteProvider = (input: {
  readonly route: Extract<RouteResult, { status: "resolved" }>["route"];
  readonly amount: string;
  readonly sourceWallet: VerifiedSourceWallet;
  readonly destinationAddress: string;
  /** Only Base to Stellar has a choice. Everything else ignores it. */
  readonly speed?: "fast" | "standard";
}) => Promise<readonly Fee[] | null>;

export type BalanceProvider = (
  user: Pick<AuthenticatedUser, "id">,
  wallets: readonly VerifiedSourceWallet[],
) => Promise<Readonly<Record<string, string | null | undefined>>>;

export type PaymentIntentInput = {
  readonly amount: string;
  readonly asset: "USDC";
  readonly recipientInput: string;
  readonly requestedSourceNetwork: Network | null;
  readonly requestedDestinationNetwork: Network | null;
};

export type CreatePaymentInput = {
  readonly idempotencyKey: string;
  readonly conversationId: string;
  readonly intentMessageId: string;
  readonly inputMode: "text" | "voice" | "manual";
  readonly intent: PaymentIntentInput;
  readonly selectedSourceWalletId: string | null;
};

export class PaymentInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentInputError";
  }
}

export class PaymentNotFoundError extends Error {
  constructor() {
    super("Payment was not found");
    this.name = "PaymentNotFoundError";
  }
}

export class PaymentConflictError extends Error {
  constructor(message = "This payment request conflicts with an existing operation") {
    super(message);
    this.name = "PaymentConflictError";
  }
}

export class PaymentProviderUnavailableError extends Error {
  constructor() {
    super("Balance or fee service is unavailable");
    this.name = "PaymentProviderUnavailableError";
  }
}

function mapRouteId(routeId: string): string {
  switch (routeId) {
    case "base_to_stellar_cctp": return "base_to_stellar";
    case "stellar_to_base_cctp": return "stellar_to_base";
    default: return routeId;
  }
}

function mapRail(rail: string): string {
  switch (rail) {
    case "stellar_usdc": return "stellar_direct";
    case "base_usdc": return "base_direct";
    default: return rail;
  }
}

export function validateFeeList(input: readonly Fee[] | null): readonly Fee[] | null {
  if (input === null) return null;
  if (!Array.isArray(input) || input.length > 12) throw new PaymentProviderUnavailableError();
  for (const fee of input) {
    if (
      !fee ||
      !["network", "provider", "sponsor"].includes(fee.kind) ||
      !["sender", "recipient", "sponsor"].includes(fee.payer) ||
      typeof fee.amount !== "string" || !/^(?:0|[1-9]\d{0,19})(?:\.\d{1,18})?$/.test(fee.amount) ||
      typeof fee.asset !== "string" || !/^[A-Z0-9]{2,12}$/.test(fee.asset) ||
      typeof fee.label !== "string" || !fee.label.trim() || fee.label.length > 80
    ) throw new PaymentProviderUnavailableError();
  }
  return input;
}

/** Recover an existing payment before consulting live providers on a retry. */
export async function findPaymentReplay(
  user: Pick<AuthenticatedUser, "id">,
  input: CreatePaymentInput,
): Promise<Record<string, unknown> | null> {
  const sql = getSqlClient();
  const rows = await sql`
    SELECT p.id, p.status, p.route_id, p.source_network, p.destination_network,
      p.rail, p.recipient_address, p.expected_recipient_amount,
      p.verified_recipient_address, p.verified_recipient_amount,
      p.source_transaction_hash, p.destination_transaction_hash,
      p.failure_code, p.fees, p.route_reasons, p.created_at, p.updated_at,
      p.conversation_id, p.intent_message_id, m.structured_intent
    FROM payments p
    JOIN messages m ON m.id = p.intent_message_id AND m.conversation_id = p.conversation_id
    WHERE p.user_id = ${user.id}::uuid AND p.idempotency_key = ${input.idempotencyKey}
    LIMIT 1
  `;
  const payment = rows[0] as Record<string, unknown> | undefined;
  if (!payment) return null;
  const saved = payment.structured_intent;
  const intent = saved && typeof saved === "object" && !Array.isArray(saved)
    ? saved as Record<string, unknown>
    : null;
  const selectedWallet = intent?.selectedSourceWallet;
  const selectedWalletId = selectedWallet && typeof selectedWallet === "object" && !Array.isArray(selectedWallet)
    ? (selectedWallet as Record<string, unknown>).id
    : null;
  const requestedWalletId = Object.hasOwn(intent ?? {}, "requestedSourceWalletId")
    ? intent?.requestedSourceWalletId
    : input.selectedSourceWalletId === null ? null : selectedWalletId;
  if (
    String(payment.conversation_id) !== input.conversationId ||
    String(payment.intent_message_id) !== input.intentMessageId ||
    intent?.action !== "send" ||
    intent.amount !== input.intent.amount ||
    intent.asset !== input.intent.asset ||
    intent.recipientInput !== input.intent.recipientInput ||
    intent.requestedSourceNetwork !== input.intent.requestedSourceNetwork ||
    intent.requestedDestinationNetwork !== input.intent.requestedDestinationNetwork ||
    intent.inputMode !== input.inputMode ||
    requestedWalletId !== input.selectedSourceWalletId
  ) throw new PaymentConflictError("The idempotency key was already used for different payment details");
  return payment;
}

function decimal18(value: string): bigint | null {
  const match = /^(0|[1-9]\d{0,19})(?:\.(\d{1,18}))?$/.exec(value);
  if (!match) return null;
  return BigInt(match[1]!) * 10n ** 18n + BigInt((match[2] ?? "").padEnd(18, "0") || "0");
}

/** Check the source's full USDC spend, including every sender-paid USDC fee. */
export function paymentSpendFitsBalance(input: {
  readonly balance: string | null | undefined;
  readonly expectedRecipientAmount: string;
  readonly fees: readonly Fee[];
}): boolean | null {
  const available = input.balance == null ? null : decimal18(input.balance);
  const expected = decimal18(input.expectedRecipientAmount);
  if (available === null || expected === null || expected <= 0n) return null;
  let spend = expected;
  for (const fee of input.fees) {
    if (fee.payer !== "sender" || fee.asset !== "USDC") continue;
    const amount = decimal18(fee.amount);
    if (amount === null) return null;
    spend += amount;
  }
  return available >= spend;
}

export async function getVerifiedSourceWallets(
  user: Pick<AuthenticatedUser, "id">,
): Promise<VerifiedSourceWallet[]> {
  const sql = getSqlClient();
  const rows = await sql`
    SELECT id, network, address
    FROM wallets
    WHERE user_id = ${user.id}::uuid AND verification_status = 'verified'
    ORDER BY network, created_at DESC, id
  `;
  return rows.flatMap((row): VerifiedSourceWallet[] => {
    if ((row.network !== "stellar" && row.network !== "base") || typeof row.address !== "string") return [];
    return [{ id: String(row.id), network: row.network, address: row.address }];
  });
}

async function getOwnedIntentMessage(userId: string, conversationId: string, intentMessageId: string): Promise<string> {
  const sql = getSqlClient();
  const rows = await sql`
    SELECT m.content
    FROM messages m
    JOIN conversations c ON c.id = m.conversation_id
    WHERE c.id = ${conversationId}::uuid
      AND c.user_id = ${userId}::uuid
      AND m.id = ${intentMessageId}::uuid
      AND m.role = 'user'
    LIMIT 1
  `;
  if (typeof rows[0]?.content !== "string") throw new PaymentInputError("Intent message was not found in this conversation");
  return rows[0].content;
}

function intentAppearsInMessage(message: string, amount: string, recipient: string): boolean {
  const written = readPaymentAmount(message);
  const amountMatches = written.status === "found" && written.amount === amount;
  const normalizedRecipient = recipient.trim().replace(/^@/, "");
  const escapedRecipient = normalizedRecipient.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const recipientMatches = normalizedRecipient.length > 0 &&
    new RegExp(`(?:^|[^\\p{L}\\p{N}_])@?${escapedRecipient}(?=$|[^\\p{L}\\p{N}_])`, "iu").test(message);
  return amountMatches && recipientMatches;
}

/** The request must carry every network the user named, and no network they did not. */
function networksMatchMessage(
  message: string,
  intent: Pick<CreatePaymentInput["intent"], "requestedSourceNetwork" | "requestedDestinationNetwork">,
): boolean {
  const written = readNetworkInstruction(message);
  if (written.conflict) return false;
  if (intent.requestedSourceNetwork === written.source &&
      intent.requestedDestinationNetwork === written.destination) return true;
  // A lone "on X" can truthfully describe either side of the payment, but it
  // can never be dropped or turned into a different network.
  if (!written.onlyOn) return false;
  const named = written.source;
  return (intent.requestedSourceNetwork === named || intent.requestedSourceNetwork === null) &&
    (intent.requestedDestinationNetwork === named || intent.requestedDestinationNetwork === null) &&
    (intent.requestedSourceNetwork !== null || intent.requestedDestinationNetwork !== null);
}

export async function validatePaymentIntentMessage(
  user: Pick<AuthenticatedUser, "id">,
  input: Pick<CreatePaymentInput, "conversationId" | "intentMessageId" | "inputMode" | "intent">,
): Promise<void> {
  const originalInput = await getOwnedIntentMessage(user.id, input.conversationId, input.intentMessageId);
  if (
    !intentAppearsInMessage(originalInput, input.intent.amount, input.intent.recipientInput) ||
    !networksMatchMessage(originalInput, input.intent)
  ) throw new PaymentInputError("Intent details do not match the saved user message");
}

function routeReasons(result: Extract<RouteResult, { status: "resolved" }>): string {
  return JSON.stringify(result.reasons);
}

/** Persist a reviewable payment and its initial route event; this never submits a transaction. */
export async function createPaymentRecord(
  user: Pick<AuthenticatedUser, "id">,
  input: CreatePaymentInput,
  route: Extract<RouteResult, { status: "resolved" }>,
  rawFees: readonly Fee[] | null,
): Promise<{ readonly payment: Record<string, unknown>; readonly reused: boolean }> {
  const fees = validateFeeList(rawFees);
  if (fees === null) throw new PaymentProviderUnavailableError();
  await validatePaymentIntentMessage(user, input);

  const sql = getSqlClient();
  const dbRouteId = mapRouteId(route.route.id);
  const dbRail = mapRail(route.route.rail);
  const parsedIntent = JSON.stringify({
    action: "send",
    amount: input.intent.amount,
    asset: input.intent.asset,
    recipientInput: input.intent.recipientInput,
    requestedSourceNetwork: input.intent.requestedSourceNetwork,
    requestedDestinationNetwork: input.intent.requestedDestinationNetwork,
    inputMode: input.inputMode,
    requestedSourceWalletId: input.selectedSourceWalletId,
    selectedSourceWallet: {
      id: route.sourceWallet.id,
      network: route.sourceWallet.network,
      address: route.sourceWallet.address,
    },
    resolvedRecipientUserId: route.recipientUserId,
    recipientUsername: route.recipientUsername,
  });
  const previewIntent = JSON.stringify({
    status: "awaiting_confirmation",
    route: route.route,
    destinationAddress: route.destinationAddress,
    reasons: route.reasons,
    fees,
  });
  const [insertedRows, resultRows] = await sql.transaction([
    sql`
      INSERT INTO payments (
        user_id,
        conversation_id,
        intent_message_id,
        idempotency_key,
        route_id,
        source_network,
        destination_network,
        rail,
        recipient_user_id,
        recipient_username,
        recipient_address,
        asset,
        expected_recipient_amount,
        status,
        route_reasons,
        fees
      )
      SELECT
        ${user.id}::uuid,
        ${input.conversationId}::uuid,
        ${input.intentMessageId}::uuid,
        ${input.idempotencyKey},
        ${dbRouteId},
        ${route.route.sourceNetwork},
        ${route.route.destinationNetwork},
        ${dbRail},
        ${route.recipientUserId}::uuid,
        ${route.recipientUsername},
        ${route.destinationAddress},
        'USDC',
        ${input.intent.amount}::numeric,
        'awaiting_confirmation',
        ${routeReasons(route)}::jsonb,
        ${JSON.stringify(fees)}::jsonb
      FROM wallets source_wallet
      WHERE source_wallet.id = ${route.sourceWallet.id}::uuid
        AND source_wallet.user_id = ${user.id}::uuid
        AND source_wallet.network = ${route.route.sourceNetwork}
        AND source_wallet.address = ${route.sourceWallet.address}
        AND source_wallet.verification_status = 'verified'
        AND (
          ${route.recipientUserId}::uuid IS NULL
          OR EXISTS (
            SELECT 1 FROM wallets destination_wallet
            WHERE destination_wallet.user_id = ${route.recipientUserId}::uuid
              AND destination_wallet.network = ${route.route.destinationNetwork}
              AND destination_wallet.normalized_address = CASE destination_wallet.network
                WHEN 'base' THEN lower(${route.destinationAddress})
                ELSE ${route.destinationAddress}
              END
              AND destination_wallet.verification_status = 'verified'
          )
          OR EXISTS (
            SELECT 1
            FROM contacts c
            JOIN contact_wallets cw ON cw.contact_id = c.id
            WHERE c.owner_user_id = ${user.id}::uuid
              AND c.resolved_user_id = ${route.recipientUserId}::uuid
              AND cw.network = ${route.route.destinationNetwork}
              AND cw.normalized_address = CASE cw.network
                WHEN 'base' THEN lower(${route.destinationAddress})
                ELSE ${route.destinationAddress}
              END
              AND cw.verification_status = 'verified'
          )
        )
      ON CONFLICT (user_id, idempotency_key) DO NOTHING
      RETURNING id
    `,
    sql`
      WITH target AS MATERIALIZED (
        SELECT p.*
        FROM payments p
        WHERE p.user_id = ${user.id}::uuid AND p.idempotency_key = ${input.idempotencyKey}
        FOR UPDATE
      ), compatible AS MATERIALIZED (
        SELECT p.*
        FROM target p
        WHERE p.conversation_id = ${input.conversationId}::uuid
          AND p.intent_message_id = ${input.intentMessageId}::uuid
          AND p.route_id = ${dbRouteId}
          AND p.source_network = ${route.route.sourceNetwork}
          AND p.destination_network = ${route.route.destinationNetwork}
          AND p.rail = ${dbRail}
          AND p.recipient_user_id IS NOT DISTINCT FROM ${route.recipientUserId}::uuid
          AND p.recipient_username IS NOT DISTINCT FROM ${route.recipientUsername}
          AND p.recipient_address = ${route.destinationAddress}
          AND p.expected_recipient_amount = ${input.intent.amount}::numeric
          AND p.fees = ${JSON.stringify(fees)}::jsonb
          AND EXISTS (
            SELECT 1 FROM messages m
            WHERE m.id = p.intent_message_id
              AND m.conversation_id = p.conversation_id
              AND m.role = 'user'
              AND (m.structured_intent IS NULL OR m.structured_intent = ${parsedIntent}::jsonb)
          )
      ), saved_intent AS (
        UPDATE messages m
        SET structured_intent = ${parsedIntent}::jsonb
        FROM compatible p
        WHERE m.id = p.intent_message_id
        RETURNING m.id
      ), initial_event AS (
        INSERT INTO payment_events (payment_id, event_key, stage, status, network, public_message)
        SELECT p.id, 'route_resolved', 'routing', 'awaiting_confirmation', ${route.route.sourceNetwork},
          'Payment details are ready for your review.'
        FROM compatible p
        JOIN saved_intent ON saved_intent.id = p.intent_message_id
        ON CONFLICT (payment_id, event_key) DO NOTHING
        RETURNING id
      ), preview_message AS (
        INSERT INTO messages (conversation_id, role, content, structured_intent)
        SELECT
          p.conversation_id,
          'assistant',
          'Review the recipient, amount, route, and fees before confirming.',
          ${previewIntent}::jsonb
        FROM compatible p
        JOIN initial_event ON true
        RETURNING id
      )
      SELECT
        p.id,
        p.conversation_id,
        p.intent_message_id,
        p.idempotency_key,
        p.route_id,
        p.source_network,
        p.destination_network,
        p.rail,
        p.recipient_user_id,
        p.recipient_username,
        p.recipient_address,
        p.asset,
        p.expected_recipient_amount,
        p.status,
        p.route_reasons,
        p.fees,
        p.created_at,
        p.updated_at,
        (compatible.id IS NOT NULL) AS compatible
      FROM target p
      LEFT JOIN compatible ON compatible.id = p.id
    `,
  ]);

  const inserted = (insertedRows as Record<string, unknown>[])[0];
  const row = (resultRows as Record<string, unknown>[])[0];
  if (!row) throw new PaymentInputError("The source wallet or verified recipient wallet is no longer available");
  if (row.compatible !== true) throw new PaymentConflictError("The idempotency key was already used for different payment details");
  return { payment: row, reused: !inserted };
}

export async function getPaymentWithEvents(
  user: Pick<AuthenticatedUser, "id">,
  paymentId: string,
): Promise<Record<string, unknown>> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentId)) {
    throw new PaymentInputError("Invalid payment ID");
  }
  const sql = getSqlClient();
  const rows = await sql`
    SELECT
      p.id,
      p.status,
      p.route_id,
      p.source_network,
      (
        SELECT w.address
        FROM messages m
        JOIN wallets w ON w.id::text =
          m.structured_intent->'selectedSourceWallet'->>'id'
        WHERE m.id = p.intent_message_id
          AND m.conversation_id = p.conversation_id
          AND w.user_id = p.user_id
          AND w.network = p.source_network
          AND w.verification_status = 'verified'
        LIMIT 1
      ) AS source_address,
      p.destination_network,
      p.rail,
      p.recipient_address,
      p.recipient_username,
      p.recipient_user_id,
      p.user_id,
      p.idempotency_key,
      EXISTS (SELECT 1 FROM stellar_relayer_requests r
        WHERE r.transaction_hash = p.source_transaction_hash AND r.authorization_kind = 'owner') AS paid_by_owner,
      p.expected_recipient_amount,
      p.verified_recipient_address,
      p.verified_recipient_amount,
      p.source_transaction_hash,
      p.destination_transaction_hash,
      p.failure_code,
      p.fees,
      p.route_reasons,
      p.created_at,
      p.updated_at,
      COALESCE(
        json_agg(jsonb_build_object(
          'id', e.id,
          'stage', e.stage,
          'status', e.status,
          'network', e.network,
          'txHash', e.transaction_hash,
          'publicMessage', e.public_message,
          'errorCode', e.error_code,
          'occurredAt', e.occurred_at,
          'completedAt', e.completed_at
        ) ORDER BY e.occurred_at, e.id) FILTER (WHERE e.id IS NOT NULL),
        '[]'::json
      ) AS events
    FROM payments p
    LEFT JOIN payment_events e ON e.payment_id = p.id
    WHERE p.id = ${paymentId}::uuid AND p.user_id = ${user.id}::uuid
    GROUP BY p.id
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) throw new PaymentNotFoundError();
  return row as Record<string, unknown>;
}

/** List the user's persisted payments in stable newest-first order for activity. */
export async function listPayments(
  user: Pick<AuthenticatedUser, "id">,
  options: { beforeId?: string; limit: number },
): Promise<{ items: Record<string, unknown>[]; nextCursor: string | null }> {
  const beforeId = options.beforeId ?? "";
  if (beforeId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(beforeId)) {
    throw new PaymentInputError("Invalid payment cursor");
  }
  if (!Number.isSafeInteger(options.limit) || options.limit < 1 || options.limit > 50) {
    throw new PaymentInputError("Invalid page size");
  }

  const sql = getSqlClient();
  const rows = await sql`
    WITH cursor_payment AS (
      SELECT id, created_at
      FROM payments
      WHERE id = NULLIF(${beforeId}, '')::uuid AND user_id = ${user.id}::uuid
    )
    SELECT
      p.id, p.status, p.route_id, p.source_network, p.destination_network,
      p.rail, p.recipient_address, p.recipient_username, p.recipient_user_id, p.user_id, p.idempotency_key,
      EXISTS (SELECT 1 FROM stellar_relayer_requests r
        WHERE r.transaction_hash = p.source_transaction_hash AND r.authorization_kind = 'owner') AS paid_by_owner,
      p.expected_recipient_amount,
      p.verified_recipient_address, p.verified_recipient_amount,
      p.source_transaction_hash, p.destination_transaction_hash,
      p.failure_code, p.fees, p.created_at, p.updated_at
    FROM payments p
    LEFT JOIN cursor_payment c ON true
    WHERE p.user_id = ${user.id}::uuid
      AND (${beforeId} = '' OR (
        c.id IS NOT NULL AND (p.created_at, p.id) < (c.created_at, c.id)
      ))
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT ${options.limit + 1}
  `;
  const items = rows.slice(0, options.limit) as Record<string, unknown>[];
  const last = items.at(-1);
  return {
    items,
    nextCursor: rows.length > options.limit && last ? String(last.id) : null,
  };
}
