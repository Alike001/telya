import { readPaymentAmount } from "./payment-text";

export type DraftNeed = "recipient" | "amount" | "source" | "destination";
export type ConversationDraft = { readonly text: string; readonly need: DraftNeed };

/** Map a server routing question to the single detail that answers it. */
export function clarificationNeed(question: string): DraftNeed | null {
  if (/payment come from\?/i.test(question)) return "source";
  if (/recipient receive/i.test(question)) return "destination";
  return null;
}

/**
 * Turn a short answer into the complete request it belongs to. The combined text
 * is what gets saved and validated, so nothing is inferred beyond the user's words.
 * Anything that is not plainly an answer returns null and is read on its own.
 */
export function continueDraft(draft: ConversationDraft, reply: string): string | null {
  const answer = reply.trim().replace(/[.!]+$/, "");
  if (draft.need === "recipient") {
    if (/^(?:cancel|stop|nobody|yes|no)$/i.test(answer)) return null;
    const match = /^(?:to\s+)?(@[a-z0-9_]{3,30}|[a-z][a-z0-9_]{2,29}|0x[0-9a-f]{40}|[GC][A-Z2-7]{55})$/i.exec(answer);
    if (!match) return null;
    const recipient = match[1]!;
    const isAddress = /^(?:0x[0-9a-fA-F]{40}|[GC][A-Z2-7]{55})$/.test(recipient);
    return `${draft.text.replace(/[.!?\s]+$/, "")} to ${isAddress || recipient.startsWith("@") ? recipient : `@${recipient}`}`;
  }
  if (draft.need === "amount") {
    if (!/^\$?[\d.,]+\s*(?:usdc|usd|dollars?)?$/i.test(answer)) return null;
    const reading = readPaymentAmount(answer);
    if (reading.status !== "found") return null;
    return /\busdc\b/i.test(draft.text)
      ? draft.text.replace(/\busdc\b/i, `${reading.amount} USDC`)
      : `${draft.text.replace(/[.!?\s]+$/, "")} ${reading.amount} USDC`;
  }
  const network = /^(?:(?:from|on|to|use|my|via)\s+)*(stellar|base)(?:\s+(?:testnet|sepolia|network|wallet))?$/i.exec(answer)?.[1];
  if (!network) return null;
  const label = network.toLowerCase() === "base" ? "Base" : "Stellar";
  const text = draft.text.replace(/[.!?\s]+$/, "");
  return draft.need === "source" ? `${text} from ${label}` : `${text}, receiving on ${label}`;
}
