import type {
  DecimalAmount,
  Network,
  PaymentIntent,
  PaymentIntentInputMode,
} from "./contracts.ts";
import { hasMultipleHandles, readNetworkInstruction, readPaymentAmount } from "./payment-text.ts";

export interface ParsedUserIntent {
  readonly kind:
    | "payment"
    | "balance_check"
    | "agent_pass_check"
    | "activity_check"
    | "contacts_check"
    | "ramp_check"
    | "judge_check"
    | "clarification"
    | "unknown";
  readonly originalInput: string;
  readonly inputMode: PaymentIntentInputMode;
  readonly amount?: DecimalAmount | undefined;
  readonly recipientInput?: string | undefined;
  readonly requestedSourceNetwork?: Network | undefined;
  readonly requestedDestinationNetwork?: Network | undefined;
  readonly clarificationQuestion?: string | undefined;
  /** The text is unsafe to interpret; no AI draft may override this. */
  readonly blocked?: true | undefined;
  readonly options?: readonly {
    readonly label: string;
    readonly sourceNetwork: Network;
    readonly destinationNetwork: Network;
    readonly railDescription: string;
  }[] | undefined;
}

/**
 * Deterministically parses natural language payment and query statements.
 * LLMs may suggest structured intent, but this deterministic parser validates
 * amounts, handles, networks, and ambiguity.
 */
export function parseNaturalLanguageIntent(
  input: string,
  inputMode: PaymentIntentInputMode = "text",
): ParsedUserIntent {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      kind: "unknown",
      originalInput: input,
      inputMode,
    };
  }

  const lower = trimmed.toLowerCase();
  if (looksLikePayment(trimmed)) return parsePayment(trimmed, inputMode);

  // Balance query intent
  if (
    lower.includes("balance") ||
    lower.includes("how much") ||
    lower === "bal" ||
    lower.includes("check my wallet") ||
    /\bwetin (?:i|dey) (?:get|for|my)\b/.test(lower)
  ) {
    return {
      kind: "balance_check",
      originalInput: trimmed,
      inputMode,
    };
  }

  if (lower.includes("contact") || lower.includes("who can i pay")) {
    return { kind: "contacts_check", originalInput: trimmed, inputMode };
  }

  if (
    lower.includes("moneygram") || lower.includes("deposit cash") ||
    lower.includes("withdraw cash") || lower.includes("cash in") || lower.includes("cash out")
  ) {
    return { kind: "ramp_check", originalInput: trimmed, inputMode };
  }

  if (
    lower.includes("judge mode") || lower.includes("testnet guide") ||
    lower.includes("how to test telya") || lower.includes("evaluator guide")
  ) {
    return { kind: "judge_check", originalInput: trimmed, inputMode };
  }

  // Agent pass check intent
  if (
    lower.includes("agent pass") ||
    lower.includes("agent allowance") ||
    lower.includes("spending limit") ||
    lower.includes("my passes")
  ) {
    return {
      kind: "agent_pass_check",
      originalInput: trimmed,
      inputMode,
    };
  }

  // Activity / timeline query intent
  if (
    lower.includes("activity") ||
    lower.includes("history") ||
    lower.includes("where is my money") ||
    /\bwhere (?:my )?money dey\b|\b(?:my )?money (?:don|never) reach\b/.test(lower) ||
    lower.includes("transactions") ||
    lower.includes("my payments") ||
    lower.includes("past payments")
  ) {
    return {
      kind: "activity_check",
      originalInput: trimmed,
      inputMode,
    };
  }

  return parsePayment(trimmed, inputMode);
}

/** "Pay @history 5" is a payment even though it contains a query keyword. */
function looksLikePayment(text: string): boolean {
  return /^(?:please\s+)?(?:send|pay|transfer|give)\b/i.test(text) &&
    (/@[a-z0-9_]{3,30}/i.test(text) || readPaymentAmount(text).status !== "missing");
}

const NOT_A_RECIPIENT = new Set([
  "stellar", "steller", "stella", "base", "send", "pay", "transfer", "give", "the", "this", "that", "him", "her", "them", "you",
]);

function readRecipient(text: string): string | undefined {
  const handle = text.match(/@([a-zA-Z0-9_]{3,30})/)?.[1];
  if (handle) return `@${handle.toLowerCase()}`;
  for (const match of text.matchAll(/\bto\s+([0-9a-zA-Z_]{3,56})\b/gi)) {
    const value = match[1]!;
    if (NOT_A_RECIPIENT.has(value.toLowerCase())) continue;
    return /^(?:0x[0-9a-fA-F]{40}|[GC][A-Z2-7]{55})$/.test(value) ? value : `@${value.toLowerCase()}`;
  }
  return undefined;
}

function parsePayment(trimmed: string, inputMode: PaymentIntentInputMode): ParsedUserIntent {
  const reading = readPaymentAmount(trimmed);
  const recipientInput = readRecipient(trimmed);
  const networks = readNetworkInstruction(trimmed);
  const ask = (clarificationQuestion: string, extra: Partial<ParsedUserIntent> = {}): ParsedUserIntent => ({
    kind: "clarification", originalInput: trimmed, inputMode, clarificationQuestion, ...extra,
  });

  if (recipientInput || reading.status === "found") {
    if (hasMultipleHandles(trimmed)) {
      return ask("Telya pays one person at a time. Who should receive this payment?", { blocked: true });
    }
    if (networks.conflict) {
      return ask("Your message names conflicting networks. Please say the payment again with one network.", { blocked: true });
    }
  }
  if (reading.status === "invalid" && (recipientInput || /\b(?:send|pay|transfer|give)\b/i.test(trimmed))) {
    return ask(
      "I couldn't read one exact amount. Please say it again with a single positive amount, such as “Send 5 USDC to @alice”.",
      { blocked: true },
    );
  }
  const amount = reading.status === "found" ? reading.amount : undefined;
  if (amount && !recipientInput) {
    return ask(`Who would you like to send ${amount} USDC to?`, { amount });
  }
  if (recipientInput && !amount) {
    return ask(`How much USDC would you like to send to ${recipientInput}?`, { recipientInput });
  }
  if (amount && recipientInput) {
    return {
      kind: "payment",
      originalInput: trimmed,
      inputMode,
      amount,
      recipientInput,
      requestedSourceNetwork: networks.source ?? undefined,
      requestedDestinationNetwork: networks.destination ?? undefined,
    };
  }
  return { kind: "unknown", originalInput: trimmed, inputMode };
}
