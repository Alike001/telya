import type { ChatCard } from "./chat-cards";
import type { PaymentReview } from "./conversation-payment";

export type PaymentRequest = {
  readonly text: string;
  readonly inputMode: "text" | "voice";
  readonly conversationId: string;
  readonly messageId: string;
  readonly amount: string;
  readonly recipientInput: string;
  readonly source: "stellar" | "base" | null;
  readonly destination: "stellar" | "base" | null;
  readonly speed: "fast" | "standard";
};

export interface ChatMessage {
  readonly id: string;
  readonly sender: "user" | "telya";
  readonly text: string;
  readonly timestamp: string;
  readonly review?: PaymentReview;
  readonly recipientLabel?: string;
  /** Circle must be allowed to move this exact amount before the request can be retried. */
  readonly allowance?: { readonly amount: string; readonly request: PaymentRequest };
  /** What produced this review, so the same request can be priced the other way. */
  readonly request?: PaymentRequest;
  readonly connect?: "base" | "passkey";
  /** A payment from earlier in a saved chat, shown in its current state. */
  readonly paymentId?: string;
  readonly card?: ChatCard;
  readonly choices?: readonly string[];
  readonly link?: { readonly label: string; readonly href: string };
}

export interface ConversationSessionState {
  readonly messages: readonly ChatMessage[];
  readonly conversationId: null;
}

export const conversationWelcome: ChatMessage = {
  id: "welcome-1",
  sender: "telya",
  text: "Who would you like to pay? You’ll see the recipient, amount, route and fees before anything moves.",
  timestamp: "Just now",
};

/** Return a fresh, identity-neutral conversation with no persisted review. */
export function resetConversationSession(): ConversationSessionState {
  return { messages: [conversationWelcome], conversationId: null };
}
