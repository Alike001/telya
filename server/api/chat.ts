import { authenticateRequest } from "../auth/privy.ts";
import type { AuthenticatedUser } from "../auth/privy.ts";
import { generateReply, type ReplyTurn } from "../ai/reply.ts";
import {
  appendAssistantMessage,
  ConversationInputError,
  ConversationNotFoundError,
  countRecentUserMessages,
  listConversationMessages,
} from "../conversations/service.ts";
import { listContacts } from "../contacts/service.ts";
import { readVerifiedWalletBalances } from "../payments/balances.ts";
import { getVerifiedSourceWallets, listPayments } from "../payments/service.ts";
import { isBareApproval } from "../../src/domain/reply-guard.ts";
import { parseNaturalLanguageIntent } from "../../src/domain/intent-parser.ts";
import { createAuthenticatedHandler, isRecord, jsonResponse, readJson } from "./http.ts";
import type { AuthenticateRequest } from "./http.ts";

type User = Pick<AuthenticatedUser, "id">;
export type ChatReply = {
  readonly text: string;
  readonly link?: { readonly label: string; readonly href: string };
};

const STAGES: Record<string, string> = {
  awaiting_confirmation: "waiting for your approval",
  authorized: "approved, not yet submitted",
  submitted: "submitted, waiting for confirmation",
  source_confirmed: "confirmed on the sending network",
  awaiting_attestation: "waiting for Circle to attest it",
  destination_submitted: "arriving at the recipient's network",
  destination_confirmed: "being verified",
  recipient_verified: "being verified",
  completed: "delivered and verified",
  failed: "failed",
};

function amount(value: unknown): string {
  const text = String(value);
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

async function balanceReply(user: User): Promise<ChatReply> {
  const wallets = await getVerifiedSourceWallets(user);
  if (wallets.length === 0) {
    return { text: "You don't have a verified wallet yet. Set up your account first.", link: { label: "Set up account", href: "/onboarding" } };
  }
  let balances: Readonly<Record<string, string | null | undefined>>;
  try {
    balances = await readVerifiedWalletBalances(user as AuthenticatedUser, wallets);
  } catch {
    return { text: "I can't read your balances right now, so I won't guess. Please try again in a moment." };
  }
  // Newest first. An older Stellar account is named separately so it never looks spendable here.
  const main = wallets.filter((wallet, index) => wallets.findIndex((item) => item.network === wallet.network) === index);
  const others = wallets.filter((wallet) => !main.includes(wallet) && Number(balances[wallet.id] ?? 0) > 0);
  const lines = main.map((wallet) => {
    const value = balances[wallet.id];
    const place = wallet.network === "stellar" ? "Stellar" : "Base";
    return value == null ? `${place} is unavailable` : `${amount(value)} USDC on ${place}`;
  });
  const extra = others.map((wallet) => ` Another ${wallet.network === "stellar" ? "Stellar" : "Base"} account of yours, ending ${wallet.address.slice(-4)}, has ${amount(balances[wallet.id])} USDC.`);
  return { text: `You have ${lines.join(" and ")}.${extra.join("")}` };
}

async function activityReply(user: User): Promise<ChatReply> {
  const { items } = await listPayments(user, { limit: 5 });
  const latest = items[0];
  if (!latest) return { text: "You haven't made a payment yet. When you do, I'll show you every stage." };
  const moving = items.filter((item) => !["completed", "failed", "awaiting_confirmation"].includes(String(item.status)));
  const pick = moving[0] ?? latest;
  const address = String(pick.recipient_address);
  const to = typeof pick.recipient_username === "string" ? `@${pick.recipient_username}` : `${address.slice(0, 6)}…${address.slice(-4)}`;
  const text = `${moving.length > 0 ? "Your payment in progress" : "Your latest payment"} is ${amount(pick.expected_recipient_amount)} USDC to ${to}. Status: ${STAGES[String(pick.status)] ?? "recorded"}.${moving.length > 1 ? ` ${moving.length - 1} more ${moving.length === 2 ? "is" : "are"} also moving.` : ""}`;
  return { text, link: { label: "Open Activity", href: "#activity" } };
}

/** Anything about money is answered from verified records; only the rest reaches the model. */
export async function composeReply(
  user: User,
  text: string,
  history: readonly ReplyTurn[],
  reply: typeof generateReply = generateReply,
): Promise<ChatReply> {
  if (isBareApproval(text)) {
    return { text: "Saying yes never moves money. If a payment is waiting, check the card and approve it there. Otherwise, tell me who to pay and how much." };
  }
  const parsed = parseNaturalLanguageIntent(text);
  switch (parsed.kind) {
    case "balance_check": return balanceReply(user);
    case "activity_check": return activityReply(user);
    case "contacts_check": {
      const contacts = await listContacts(user);
      const names = contacts.slice(0, 5).map((contact) => contact.username ? `@${contact.username}` : contact.displayName).filter(Boolean);
      return {
        text: names.length > 0 ? `You can pay ${names.join(", ")}${contacts.length > 5 ? ` and ${contacts.length - 5} more` : ""}.` : "You haven't saved anyone yet. Save a username to pay them faster.",
        link: { label: "Open Contacts", href: "#contacts" },
      };
    }
    case "agent_pass_check":
      return { text: "An Agent Pass gives an agent a limited USDC allowance that ends by itself and that you can revoke. Your pass and what it has spent are in Agent Pass.", link: { label: "Open Agent Pass", href: "#agent-pass" } };
    case "ramp_check":
      return { text: "Cash in and out isn't available yet. To get testnet USDC, press Add money on the home screen." };
    case "judge_check":
      return { text: "The judge walkthrough takes about five minutes and links every claim to its proof.", link: { label: "Open walkthrough", href: "/docs/judge-walkthrough" } };
    case "clarification":
      return { text: parsed.clarificationQuestion ?? "Who should I pay, and how much?" };
    default:
  }
  return {
    text: await reply([...history, { role: "user", content: text }]) ??
      "I can send USDC, check your balances, track a payment, or explain how Telya works. Try “Send 1 USDC to @alice” or “Where is my money?”",
  };
}

export function createChatHandler(options: {
  readonly authenticate?: AuthenticateRequest;
  readonly reply?: typeof generateReply;
} = {}) {
  return createAuthenticatedHandler(
    options.authenticate ?? authenticateRequest,
    async (request, user) => {
      if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);
      const body = await readJson(request);
      if (!isRecord(body) || typeof body.conversationId !== "string" || typeof body.messageId !== "string") {
        return jsonResponse({ error: "conversation_message_required" }, 400);
      }
      const messages = await listConversationMessages(user, body.conversationId, 20);
      const at = messages.findIndex((message) => message.id === body.messageId && message.role === "user");
      const message = messages[at];
      if (!message) return jsonResponse({ error: "message_not_found" }, 404);
      const answered = messages[at + 1];
      if (answered?.role === "assistant") return jsonResponse({ reply: { text: answered.content } });
      if (await countRecentUserMessages(user) > 20) {
        return jsonResponse({ reply: { text: "You're going a little fast for me. Give it a minute and try again." } }, 429);
      }
      const history = messages.slice(Math.max(0, at - 8), at).map(({ role, content }) => ({ role, content }));
      const reply = await composeReply(user, message.content, history, options.reply);
      await appendAssistantMessage(user, body.conversationId, reply.text, reply.link ? { link: reply.link } : null);
      return jsonResponse({ reply });
    },
    (error) => {
      if (error instanceof ConversationInputError) return jsonResponse({ error: "invalid_conversation" }, 400);
      if (error instanceof ConversationNotFoundError) return jsonResponse({ error: "conversation_not_found" }, 404);
      return null;
    },
  );
}
