import { FAST_FEE_HEADROOM, isFastReview } from "../../domain/circle-fast";
import { explainAgentRefusal } from "../../domain/agent-error";
import type {
  ConnectedSmartAccount,
  SmartAccountLifecycleKit,
  SmartAccountPublicConfig,
} from "../../stellar/smart-account";
import type {
  StellarUsdcSubmission,
  StellarUsdcTransferKit,
} from "../../stellar/usdc";
import type {
  StellarCctpConfig,
  StellarCctpSourceKit,
} from "../../stellar/cctp";
import { normalizeStellarUsdcAmount } from "../../stellar/usdc";
import { BaseEvmError, type Eip1193Provider } from "../../base/evm";
import {
  apiMessage,
  parseAuthorizationReady,
  parseBaseCctpAuthorization,
  parseBaseDirectAuthorization,
  parseBaseToStellarReconciliation,
  parseCctpAuthorizationReady,
  parseCctpReconciliation,
  parseCompletedPaymentReceipt,
  parseReconciliation,
  parseStellarCctpConfig,
} from "./conversation-payment";
import type {
  PaymentExecutionResult,
  PaymentReview,
} from "./conversation-payment";

export type AuthenticatedRequest = (input: string, init: RequestInit) => Promise<Response>;
type ConversationPaymentKit = StellarUsdcTransferKit & SmartAccountLifecycleKit;
type ConversationCctpKit = ConversationPaymentKit & StellarCctpSourceKit;

export type CctpApprovalResult = {
  readonly status: "approved" | "already_approved" | "status_unknown";
  readonly message: string;
};

function stellarReviewGrossRaw(review: PaymentReview): bigint {
  let total = normalizeStellarUsdcAmount(review.expectedRecipientAmount).raw;
  for (const fee of review.fees) {
    if (fee.kind === "provider" && fee.asset === "USDC" && fee.payer === "sender" &&
        !/^0+(?:\.0+)?$/.test(fee.amount)) {
      total += normalizeStellarUsdcAmount(fee.amount).raw;
    }
  }
  return total;
}

/** Separate passkey action. The browser presents exact approval terms before signing. */
export async function approveConversationCctpAllowance(
  review: PaymentReview,
  input: {
    readonly config: SmartAccountPublicConfig | null;
    readonly smartAccount: ConnectedSmartAccount | null;
    readonly request: AuthenticatedRequest;
    readonly createKit: (config: SmartAccountPublicConfig) => ConversationCctpKit;
    readonly restoreAccount: (kit: ConversationCctpKit) => Promise<ConnectedSmartAccount | null>;
    readonly submitApproval: (input: {
      readonly kit: ConversationCctpKit;
      readonly config: StellarCctpConfig;
      readonly amount: string;
      readonly expirationLedger: number;
    }) => Promise<{ readonly txHash: string }>;
    readonly confirmReview: (details: string) => boolean;
  },
): Promise<CctpApprovalResult> {
  if (review.routeId !== "stellar_to_base" || review.status !== "awaiting_confirmation" ||
      !input.config || !input.smartAccount) {
    throw new Error("Only an exact, unsubmitted Stellar-to-Base payment can request Circle approval.");
  }
  const response = await input.request("/api/payments/stellar/cctp/approval/authorize", {
    method: "POST", credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ paymentId: review.id }),
  });
  const payload: unknown = await response.json();
  if (response.ok && typeof payload === "object" && payload !== null &&
      "status" in payload && payload.status === "already_approved") {
    return { status: "already_approved", message: "The exact Circle allowance is already sufficient. Confirm this payment separately when ready." };
  }
  const data = payload && typeof payload === "object" && !Array.isArray(payload)
    ? payload as Record<string, unknown> : null;
  const approval = data?.approval && typeof data.approval === "object" && !Array.isArray(data.approval)
    ? data.approval as Record<string, unknown> : null;
  if (!response.ok || data?.status !== "approval_authorization_ready" || !approval ||
      approval.paymentId !== review.id || typeof approval.owner !== "string" ||
      typeof approval.spender !== "string" || typeof approval.amount !== "string" ||
      typeof approval.expirationLedger !== "number" ||
      !Number.isSafeInteger(approval.expirationLedger)) {
    throw new Error(apiMessage(payload, "The exact Circle approval could not be prepared."));
  }
  const configResponse = await input.request("/api/stellar/cctp/config", {
    cache: "no-store", credentials: "same-origin",
  });
  const configPayload: unknown = await configResponse.json();
  const cctpConfig = configResponse.ok ? parseStellarCctpConfig(configPayload) : null;
  if (!cctpConfig || approval.spender !== cctpConfig.tokenMessenger ||
      approval.owner !== input.smartAccount.contractId ||
      normalizeStellarUsdcAmount(approval.amount).raw !== stellarReviewGrossRaw(review)) {
    throw new Error("Circle approval terms do not match this verified wallet and payment review.");
  }
  const approved = input.confirmReview(
    `Approve exactly ${approval.amount} Stellar Testnet USDC for Circle TokenMessenger ${approval.spender}?\n\n` +
    `Owner: ${approval.owner}\nPayment: ${review.id}\nAllowance expires at Stellar ledger ${approval.expirationLedger} (about one hour).\n\n` +
    "This approval does not burn or send USDC. The payment requires a separate passkey confirmation after on-chain allowance is verified.",
  );
  if (!approved) throw new Error("Circle approval cancelled. No transaction was submitted.");
  const kit = input.createKit({ ...input.config, relayerUrl: "/api/stellar/relayer/payment" });
  const restored = await input.restoreAccount(kit);
  if (!restored || restored.contractId !== approval.owner) {
    throw new Error("The active passkey does not match the verified Stellar source wallet.");
  }
  let transactionHash: string;
  try {
    const submitted = await input.submitApproval({
      kit, config: cctpConfig, amount: approval.amount,
      expirationLedger: approval.expirationLedger,
    });
    transactionHash = submitted.txHash;
  } catch {
    return {
      status: "status_unknown",
      message: "Approval submission returned no verifiable result. Check the on-chain allowance before trying again; no burn was requested.",
    };
  }
  let allowanceVerified = false;
  try {
    const statusResponse = await input.request(
      `/api/payments/stellar/cctp/approval/authorize?id=${encodeURIComponent(review.id)}`,
      { cache: "no-store", credentials: "same-origin" },
    );
    const statusPayload: unknown = await statusResponse.json();
    allowanceVerified = statusResponse.ok && Boolean(
      statusPayload && typeof statusPayload === "object" && "status" in statusPayload &&
      statusPayload.status === "ready" && "amount" in statusPayload &&
      typeof statusPayload.amount === "string" &&
      normalizeStellarUsdcAmount(statusPayload.amount).raw === stellarReviewGrossRaw(review),
    );
  } catch {
    allowanceVerified = false;
  }
  if (!allowanceVerified) {
    return {
      status: "status_unknown",
      message: `Approval transaction ${transactionHash} finalized, but the exact on-chain allowance could not be verified. Check it before confirming payment.`,
    };
  }
  return {
    status: "approved",
    message: `The exact Circle allowance is verified on Stellar transaction ${transactionHash}. The USDC burn has not been submitted; confirm this payment separately.`,
  };
}

function equalAmount(left: string, right: string): boolean {
  const normalize = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return `${whole}.${fraction.replace(/0+$/, "")}`;
  };
  return normalize(left) === normalize(right);
}

function baseUsdcUnits(value: string): bigint | null {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,18}))?$/.exec(value);
  if (!match) return null;
  const fraction = match[2] ?? "";
  // PostgreSQL renders numeric(38,18) with trailing zeroes. Accept those
  // canonical zeroes without rounding a nonzero sub-micro-USDC amount.
  if (fraction.length > 6 && /[1-9]/.test(fraction.slice(6))) return null;
  return BigInt(match[1]!) * 1_000_000n + BigInt(fraction.slice(0, 6).padEnd(6, "0") || "0");
}

function baseCctpAuthorizationMatchesReview(
  review: PaymentReview,
  authorization: { readonly burnAmount: string; readonly maxFee: string; readonly forwardRecipient: string; readonly mintRecipient: string; readonly destinationCaller: string },
): boolean {
  if (authorization.forwardRecipient !== review.recipientAddress ||
      authorization.destinationCaller !== authorization.mintRecipient) return false;
  const expected = baseUsdcUnits(review.expectedRecipientAmount);
  const burn = baseUsdcUnits(authorization.burnAmount);
  const maxFee = baseUsdcUnits(authorization.maxFee);
  if (expected === null || burn === null || maxFee === null) return false;
  let reviewedFee = 0n;
  for (const fee of review.fees) {
    if (fee.kind !== "provider" || fee.asset !== "USDC" || fee.payer !== "sender") continue;
    const units = baseUsdcUnits(fee.amount);
    if (units === null) return false;
    reviewedFee += units;
  }
  return maxFee === (reviewedFee > 0n ? reviewedFee + FAST_FEE_HEADROOM : 0n) && burn === expected + reviewedFee;
}

async function completedReceipt(
  review: PaymentReview,
  transactionHash: string,
  request: AuthenticatedRequest,
  pendingMessage: string,
): Promise<PaymentExecutionResult> {
  const receiptResponse = await request(
    `/api/payments?id=${encodeURIComponent(review.id)}`,
    { cache: "no-store", credentials: "same-origin" },
  );
  const receiptPayload: unknown = await receiptResponse.json();
  const completed = receiptResponse.ok
    ? parseCompletedPaymentReceipt(receiptPayload, review, transactionHash)
    : null;
  return completed ?? {
    status: "pending",
    transactionHash,
    message: pendingMessage,
  };
}

export async function reconcileConversationPayment(
  review: PaymentReview,
  submittedTransactionHash: string | undefined,
  request: AuthenticatedRequest,
): Promise<PaymentExecutionResult> {
  const response = await request(
    `/api/payments/stellar/direct/reconcile?id=${encodeURIComponent(review.id)}`,
    { method: "POST", credentials: "same-origin" },
  );
  const payload: unknown = await response.json();
  const reconciliation = parseReconciliation(payload);
  if (!reconciliation) {
    throw new Error(apiMessage(
      payload,
      "The submitted payment status could not be verified. Do not submit it again.",
    ));
  }
  if (
    submittedTransactionHash &&
    reconciliation.transactionHash !== submittedTransactionHash
  ) {
    throw new Error("The persisted transaction hash does not match this submission. Do not submit again.");
  }
  if (reconciliation.status === "failed") {
    return {
      status: "failed",
      transactionHash: reconciliation.transactionHash,
      message: `The finalized transaction failed exact payment verification (${reconciliation.reason}).`,
    };
  }
  if (reconciliation.status === "pending") {
    return {
      status: "pending",
      transactionHash: reconciliation.transactionHash,
      message: "Sent on Stellar. I’m checking that the right person got the right amount.",
    };
  }
  return completedReceipt(
    review,
    reconciliation.transactionHash,
    request,
    "It reached Stellar. I’m checking the person and the exact amount.",
  );
}

export async function reconcileConversationCctpPayment(
  review: PaymentReview,
  submittedSourceHash: string | undefined,
  request: AuthenticatedRequest,
): Promise<PaymentExecutionResult> {
  const response = await request(
    `/api/payments/base/cctp/source?id=${encodeURIComponent(review.id)}`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(submittedSourceHash
        ? { sourceTransactionHash: submittedSourceHash }
        : {}),
    },
  );
  const payload: unknown = await response.json();
  const reconciliation = response.ok || response.status === 202
    ? parseCctpReconciliation(payload)
    : null;
  if (!reconciliation) {
    throw new Error(apiMessage(
      payload,
      "The cross-chain payment status could not be verified. Do not submit it again.",
    ));
  }
  if (submittedSourceHash && reconciliation.status !== "completed" &&
      reconciliation.sourceTransactionHash !== submittedSourceHash.replace(/^0x/i, "").toLowerCase()) {
    throw new Error("The persisted Stellar burn hash does not match this submission. Do not submit again.");
  }
  if (reconciliation.status !== "completed") {
    return {
      status: "pending",
      transactionHash: reconciliation.sourceTransactionHash,
      message: "The Stellar burn is recorded. Circle attestation, Base finality, and exact recipient verification are still pending.",
    };
  }
  return completedReceipt(
    review,
    reconciliation.destinationTransactionHash,
    request,
    "It reached Base. I’m checking the person and the exact amount.",
  );
}

export async function reconcileConversationBaseDirectPayment(
  review: PaymentReview,
  transactionHash: string,
  request: AuthenticatedRequest,
): Promise<PaymentExecutionResult> {
  const response = await request(`/api/payments/base/direct?id=${encodeURIComponent(review.id)}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transactionHash }),
  });
  const payload: unknown = await response.json();
  const result = response.ok || response.status === 202 ? parseReconciliation(payload) : null;
  if (!result || result.status === "failed" ||
      result.transactionHash.toLowerCase() !== transactionHash.toLowerCase()) {
    throw new Error(apiMessage(payload, "The Base payment hash could not be verified. Do not submit again."));
  }
  if (result.status === "pending") {
    return {
      status: "pending",
      transactionHash: result.transactionHash,
      message: result.included
        ? "It’s in their wallet. Base makes it permanent in about 20 minutes, then I’ll mark it delivered."
        : "Sent to Base. I’m waiting for it to appear.",
      ...(result.included ? { arrived: true as const } : {}),
    };
  }
  return completedReceipt(
    review,
    result.transactionHash,
    request,
    "It reached Base. I’m checking the person and the exact amount.",
  );
}

export async function reconcileConversationBaseToStellarPayment(
  review: PaymentReview,
  sourceTransactionHash: string,
  request: AuthenticatedRequest,
): Promise<PaymentExecutionResult> {
  const response = await request(`/api/payments/base/cctp/source?id=${encodeURIComponent(review.id)}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sourceTransactionHash }),
  });
  const payload: unknown = await response.json();
  const result = response.ok || response.status === 202
    ? parseBaseToStellarReconciliation(payload)
    : null;
  if (!result) {
    throw new Error(apiMessage(payload, "The Base CCTP status could not be verified. Do not submit again."));
  }
  if (result.status !== "completed") {
    if (result.sourceTransactionHash !== sourceTransactionHash.toLowerCase()) {
      throw new Error("The persisted Base burn hash differs from this wallet submission. Do not submit again.");
    }
    return {
      status: "pending",
      transactionHash: result.sourceTransactionHash,
      message: isFastReview(review)
        ? "It left Base. Circle is carrying it to Stellar, usually in about a minute."
        : "It left Base. Circle waits for Base to make it permanent, which takes about 20 minutes, then delivers it on Stellar.",
    };
  }
  return completedReceipt(
    review,
    result.destinationTransactionHash,
    request,
    "It reached Stellar. I’m checking the person and the exact amount.",
  );
}

/** Payments this tab saw the wallet refuse, so a person can change their mind at once. */
const refused = new Set<string>();
const retryHeaders = (id: string): Record<string, string> => ({ "content-type": "application/json", ...(refused.has(id) ? { "x-wallet-declined": "1" } : {}) });
/** Base was searched and nothing left the wallet, so approving again is safe. */
export class ClearToRetryError extends Error {}
export function noteNothingLeft(id: string): void { refused.add(id); }
/** A refusal of one speed is a refusal of the same request at the other speed. */
export function carryRefusal(from: string, to: string): void {
  if (refused.has(from)) refused.add(to);
}
const UNSURE = "Your wallet didn’t say whether it sent this. Press Check now and I’ll look on Base before anything else happens.";
const DECLINED = "You declined in your wallet, so nothing moved. You can approve when you’re ready.";

/** EIP-1193 code 4001 is the wallet's own statement that the person said no. */
export function declinedInWallet(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    if ((current as { code?: unknown }).code === 4001) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** The server found this exact transfer on-chain, so it is verified instead of sent again. */
export function alreadySubmittedHash(payload: unknown): string | null {
  const value = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  return value.error === "already_submitted" && typeof value.transactionHash === "string" &&
    /^0x[0-9a-f]{64}$/.test(value.transactionHash) ? value.transactionHash : null;
}

export async function executeConversationPayment(
  review: PaymentReview,
  input: {
    readonly config: SmartAccountPublicConfig | null;
    readonly smartAccount: ConnectedSmartAccount | null;
    readonly request: AuthenticatedRequest;
    readonly createKit: (config: SmartAccountPublicConfig) => ConversationPaymentKit;
    readonly restoreAccount: (kit: ConversationPaymentKit) => Promise<ConnectedSmartAccount | null>;
    readonly submitTransfer: (input: {
      readonly kit: ConversationPaymentKit;
      readonly tokenContract: string;
      readonly recipient: string;
      readonly amount: string;
    }) => Promise<StellarUsdcSubmission>;
    readonly submitCctpBurn?: (input: {
      readonly kit: ConversationCctpKit;
      readonly config: StellarCctpConfig;
      readonly recipient: string;
      readonly burnAmount: string;
      readonly maxFee: string;
    }) => Promise<{ readonly txHash: string }>;
    readonly getBaseProvider?: (sender: string) => Promise<Eip1193Provider>;
    readonly submitBaseTransfer?: (input: {
      readonly provider: Eip1193Provider;
      readonly sender: string;
      readonly recipient: string;
      readonly amount: string;
    }) => Promise<string>;
    readonly submitBaseCctpBurn?: (input: {
      readonly provider: Eip1193Provider;
      readonly sender: string;
      readonly burnAmount: string;
      readonly maxFee: string;
      readonly destinationDomain: number;
      readonly mintRecipient: string;
      readonly destinationCaller: string;
      readonly forwardRecipient: string;
    }) => Promise<{ readonly transactionHash: string; readonly approvalTransactionHash?: string }>;
  },
): Promise<PaymentExecutionResult> {
  if (review.routeId === "base_to_base" && review.sourceNetwork === "base" && review.destinationNetwork === "base") {
    if (!input.getBaseProvider || !input.submitBaseTransfer) throw new Error("Base wallet execution is unavailable.");
    const response = await input.request(`/api/payments/base/direct?id=${encodeURIComponent(review.id)}`, {
      method: "POST", credentials: "same-origin", headers: retryHeaders(review.id), body: "{}",
    });
    const payload: unknown = await response.json();
    const lost = alreadySubmittedHash(payload);
    if (lost) return reconcileConversationBaseDirectPayment(review, lost, input.request);
    const authorization = response.ok ? parseBaseDirectAuthorization(payload) : null;
    if (!authorization || authorization.recipient !== review.recipientAddress.toLowerCase() ||
        !equalAmount(authorization.amount, review.expectedRecipientAmount)) {
      throw new Error(apiMessage(payload, "The Base payment authorization does not match this review."));
    }
    const provider = await input.getBaseProvider(authorization.sender);
    let transactionHash: string;
    try {
      transactionHash = await input.submitBaseTransfer({ provider, ...authorization });
    } catch (error) {
      if (declinedInWallet(error)) { refused.add(review.id); throw new Error(DECLINED); }
      refused.delete(review.id);
      return {
        status: "status_unknown", transactionHash: null,
        message: UNSURE,
      };
    }
    try {
      return await reconcileConversationBaseDirectPayment(review, transactionHash, input.request);
    } catch {
      return {
        status: "unverified", transactionHash,
        message: "Your wallet sent this, but I couldn’t check it yet. Don’t send it again.",
      };
    }
  }
  if (review.routeId === "base_to_stellar" && review.sourceNetwork === "base" && review.destinationNetwork === "stellar") {
    if (!input.getBaseProvider || !input.submitBaseCctpBurn) throw new Error("Base-to-Stellar wallet execution is unavailable.");
    const response = await input.request(`/api/payments/base/cctp/authorize?id=${encodeURIComponent(review.id)}`, {
      method: "POST", credentials: "same-origin", headers: retryHeaders(review.id), body: "{}",
    });
    const payload: unknown = await response.json();
    const lost = alreadySubmittedHash(payload);
    if (lost) return reconcileConversationBaseToStellarPayment(review, lost, input.request);
    const authorization = response.ok ? parseBaseCctpAuthorization(payload) : null;
    if (!authorization || !baseCctpAuthorizationMatchesReview(review, authorization)) {
      throw new Error(apiMessage(payload, "The Base CCTP authorization does not match this review."));
    }
    const provider = await input.getBaseProvider(authorization.sender);
    let sourceTransactionHash: string;
    try {
      const submitted = await input.submitBaseCctpBurn({ provider, ...authorization });
      sourceTransactionHash = submitted.transactionHash;
    } catch (error) {
      if (declinedInWallet(error)) { refused.add(review.id); throw new Error(DECLINED); }
      // Checked before the wallet was asked, so this one certainly did not leave.
      if (error instanceof BaseEvmError && error.code === "ALLOWANCE_LOW") { refused.add(review.id); throw new Error(error.message); }
      refused.delete(review.id);
      return {
        status: "status_unknown", transactionHash: null,
        message: UNSURE,
      };
    }
    try {
      return await reconcileConversationBaseToStellarPayment(review, sourceTransactionHash, input.request);
    } catch {
      return {
        status: "unverified", transactionHash: sourceTransactionHash,
        message: "Your wallet sent this, but I couldn’t check it yet. Don’t send it again.",
      };
    }
  }
  if (review.routeId === "stellar_to_base" &&
      review.sourceNetwork === "stellar" && review.destinationNetwork === "base") {
    if (!input.submitCctpBurn) {
      throw new Error("Stellar-to-Base passkey execution is unavailable.");
    }
    const authorizationResponse = await input.request(
      "/api/payments/stellar/cctp/authorize",
      {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paymentId: review.id }),
      },
    );
    const authorizationPayload: unknown = await authorizationResponse.json();
    const authorization = authorizationResponse.ok
      ? parseCctpAuthorizationReady(authorizationPayload)
      : null;
    if (!authorization) {
      throw new Error(apiMessage(
        authorizationPayload,
        "This cross-chain payment is not ready for passkey authorization.",
      ));
    }
    const configResponse = await input.request(
      "/api/stellar/cctp/config",
      { cache: "no-store", credentials: "same-origin" },
    );
    const configPayload: unknown = await configResponse.json();
    const cctpConfig = configResponse.ok ? parseStellarCctpConfig(configPayload) : null;
    if (!cctpConfig) {
      throw new Error(apiMessage(configPayload, "Stellar CCTP configuration is unavailable."));
    }
    if (!input.config || !input.smartAccount) throw new Error("Connect the verified Stellar passkey account before authorizing.");
    const paymentKit = input.createKit({
      ...input.config,
      relayerUrl: authorization.relayerUrl,
    }) as ConversationCctpKit;
    const restored = await input.restoreAccount(paymentKit);
    if (!restored || restored.contractId !== input.smartAccount.contractId) {
      throw new Error("The active passkey does not match the verified source wallet for this payment.");
    }
    let sourceTransactionHash: string;
    try {
      const submission = await input.submitCctpBurn({
        kit: paymentKit,
        config: cctpConfig,
        recipient: review.recipientAddress,
        burnAmount: authorization.burnAmount,
        maxFee: authorization.maxFee,
      });
      sourceTransactionHash = submission.txHash;
    } catch {
      try {
        return await reconcileConversationCctpPayment(review, undefined, input.request);
      } catch {
        return {
          status: "status_unknown",
          transactionHash: null,
          message: "The CCTP authorization response was interrupted and persisted status is temporarily unavailable. Do not submit again; refresh the existing payment status.",
        };
      }
    }
    try {
      return await reconcileConversationCctpPayment(
        review,
        sourceTransactionHash,
        input.request,
      );
    } catch {
      return {
        status: "unverified",
        transactionHash: sourceTransactionHash,
        message: "The relayer returned a Stellar burn hash without canonical cross-chain verification. Do not submit again.",
      };
    }
  }
  if (
    review.routeId !== "stellar_to_stellar" ||
    review.sourceNetwork !== "stellar" ||
    review.destinationNetwork !== "stellar"
  ) {
    throw new Error("This route is not available for direct Stellar passkey execution.");
  }
  if (!input.config || !input.smartAccount) {
    throw new Error("Connect the verified Stellar passkey account before authorizing.");
  }
  const authorizationResponse = await input.request(
    "/api/payments/stellar/direct/authorize",
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paymentId: review.id }),
    },
  );
  const authorizationPayload: unknown = await authorizationResponse.json();
  const authorization = authorizationResponse.ok
    ? parseAuthorizationReady(authorizationPayload)
    : null;
  if (!authorization) {
    throw new Error(apiMessage(
      authorizationPayload,
      "This payment is not ready for passkey authorization.",
    ));
  }
  const paymentKit = input.createKit({
    ...input.config,
    relayerUrl: authorization.relayerUrl,
  });
  const restored = await input.restoreAccount(paymentKit);
  if (!restored || restored.contractId !== input.smartAccount.contractId) {
    throw new Error("The active passkey does not match the verified source wallet for this payment.");
  }
  let submission: StellarUsdcSubmission;
  try {
    submission = await input.submitTransfer({
      kit: paymentKit,
      tokenContract: input.config.usdcContract,
      recipient: review.recipientAddress,
      amount: review.expectedRecipientAmount,
    });
  } catch {
    try {
      return await reconcileConversationPayment(review, undefined, input.request);
    } catch {
      return {
        status: "status_unknown",
        transactionHash: null,
        message: "The authorization response was interrupted and persisted status is temporarily unavailable. Do not submit again; refresh the existing payment status.",
      };
    }
  }
  if (submission.status === "failed") {
    if (submission.txHash) {
      try {
        return await reconcileConversationPayment(review, submission.txHash, input.request);
      } catch {
        return {
          status: "unverified",
          transactionHash: submission.txHash,
          message: "The relayer returned a transaction hash without canonical payment verification. Do not submit again.",
        };
      }
    }
    try {
      return await reconcileConversationPayment(review, undefined, input.request);
    } catch {
      return {
        status: "failed",
        transactionHash: null,
        message: explainAgentRefusal(submission.message),
      };
    }
  }
  return reconcileConversationPayment(review, submission.txHash, input.request);
}
