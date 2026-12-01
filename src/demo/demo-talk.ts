import { parseNaturalLanguageIntent } from "../domain/intent-parser";
import { readNetworkInstruction } from "../domain/payment-text";
import { displayAmount } from "../domain/pending-payment";
import { readAsk, readWho } from "../domain/pay-request";
import { readSpoken } from "../domain/spoken";
import { ANSWERS } from "../app/docs/answers";

export type DemoReply = {
  /** Nothing here was certain, so the assistant may answer it. */
  readonly open?: true;
  readonly save?: string;
  readonly request?: { readonly amount: string | null; readonly people: number };
  readonly text: string;
  readonly pay?: { readonly to: string; readonly amount: string };
  readonly card?: { readonly kind: "amount"; readonly to: string } | { readonly kind: "person"; readonly amount: string } | { readonly kind: "missing"; readonly to: string; readonly amount: string | null };
  readonly lines?: readonly string[];
  readonly link?: { readonly label: string; readonly href: string };
};
type State = { readonly balance: string | null; readonly kola: string | null; readonly sent: readonly { readonly to: string; readonly amount: string }[] };

const TRY = ["Send 5 USDC to @kola", "Where is my money?", "Can an AI agent spend for me?"] as const;
const STOP = new Set("there here hello please tell the a an is are do does can could i you my me to of in on it and or for what how why when where which will would should this that have has with be if not no yes your".split(" "));
const words = (text: string) => new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((word) => word.length > 2 && !STOP.has(word)));

/** The closest plain answer Telya already publishes, or nothing. It never makes one up. */
export function findAnswer(text: string): string | null {
  const asked = words(text);
  let best: { answer: string; score: number } | null = null;
  for (const [question, answer] of ANSWERS) {
    const known = words(question);
    const shared = [...asked].filter((word) => known.has(word)).length;
    const score = shared / Math.max(2, Math.min(asked.size, known.size));
    if (shared >= 2 && score >= 0.5 && (!best || score > best.score)) best = { answer, score };
  }
  return best?.answer ?? null;
}

/** Ordinary code, no AI and no server: what the demo wallet says, and which card it shows. */
export function answerDemo(said: string, state: State): DemoReply {
  const text = readSpoken(said.trim(), ["kola"]).text;
  const lower = text.toLowerCase();
  const ask = readAsk(said);
  if (ask?.kind === "email") return { text: "", card: { kind: "missing", to: ask.email, amount: ask.amount } };
  if (ask?.kind === "request") return { text: "", request: ask };
  if (/\b(?:by|with|as|make|create|send|get)\b.{0,12}\blink\b/.test(lower)) return { text: "", card: { kind: "missing", to: "A friend", amount: /(\d+(?:\.\d{1,6})?)/.exec(lower)?.[1] ?? null } };
  if (/^(?:please\s+)?(?:add|save|invite)\b/.test(lower)) {
    const name = /@?([a-z0-9_]{3,30})\s*$/.exec(lower.replace(/\b(?:add|save|invite|a|the|new|recipient|recipent|person|people|contact|friend|as|to)\b/g, " ").trim())?.[1];
    return name ? { text: "", save: name }
      : { text: "You don’t need to add anyone first. Who, and how much?", card: { kind: "person", amount: "?" } };
  }
  const who = readWho(text);
  if (who) return { text: "How much?", card: { kind: "amount", to: who } };
  const read = parseNaturalLanguageIntent(text);
  const base = readNetworkInstruction(text);
  if ((read.kind === "payment" || read.recipientInput) && (base.source === "base" || base.destination === "base" || /^0x/.test(read.recipientInput ?? ""))) {
    return { text: "The demo wallet lives on Stellar. With your own account you can also pay from Base.", link: { label: "Create my account", href: "/signin" } };
  }
  if (read.kind === "payment" && read.amount && read.recipientInput) return { text: "", pay: { to: read.recipientInput, amount: read.amount } };
  if (read.kind === "clarification" && !read.blocked && read.recipientInput) return { text: "How much?", card: { kind: "amount", to: read.recipientInput } };
  if (read.kind === "clarification" && !read.blocked && read.amount) return { text: "Who is it for?", card: { kind: "person", amount: read.amount } };
  if (read.kind === "clarification") return { text: read.clarificationQuestion ?? "Who should I pay, and how much?" };
  if (/\b(?:mcp|claude|chatgpt|cursor|connect)\b/.test(lower) && /\b(?:agent|ai|mcp|connect|claude|chatgpt|cursor)\b/.test(lower)) {
    return { text: "Yes. Telya is an MCP server, so any AI agent can connect with one click and no key. It prepares payments and you approve them. Or give it an Agent Pass and it pays alone, inside a limit Stellar enforces.", link: { label: "Add Telya to your AI app", href: "/connect" } };
  }
  if (read.kind === "agent_pass_check" || /\b(?:ai|agent|agents|bot)\b/.test(lower)) {
    return { text: "Yes, safely. You give an agent an amount and an end time, not your wallet. It pays by itself inside that limit, and your Stellar account refuses the rest. Try it now with a demo pass.", link: { label: "Open Agent Pass", href: "#agent-pass" } };
  }
  if (read.kind === "balance_check") return { text: state.balance === null ? "Your demo wallet is still opening." : `You have ${displayAmount(state.balance)} test USDC on Stellar.${state.kola ? ` Kola has ${displayAmount(state.kola)}.` : ""}`, lines: ["Send 5 USDC to @kola"] };
  if (read.kind === "activity_check" || read.kind === "contacts_check") {
    const last = state.sent[0];
    return last ? { text: `Your last payment was ${displayAmount(last.amount)} USDC to ${last.to}. It was delivered, and the proof is on your home screen.` } : { text: "You haven’t sent anything yet. Try one, it takes seconds.", lines: ["Send 5 USDC to @kola"] };
  }
  if (/\b(?:what|how).{0,12}\b(?:can|do|does|works?)\b.{0,8}\b(?:you|telya|this|i)?\b|^help\b|\bwhat is (?:this|telya)\b|\bwhat can\b/.test(lower) && !findAnswer(text)) {
    return { text: "I send digital dollars on Stellar. Say who and how much, approve, and they get it in seconds. If they aren’t on Telya, I’ll make them a link they can claim. And I can let an AI agent spend a little for you, with a limit Stellar enforces.", lines: TRY };
  }
  const answer = findAnswer(text);
  if (answer) return { text: answer };
  if (/^(?:hi|hello|hey|yo|good (?:morning|afternoon|evening)|how far|wetin dey|abeg)\b/.test(lower)) return { text: "Hello! You’re in a real demo wallet. Who are we paying?", lines: TRY };
  if (/\b(?:thanks?|thank you|nice|cool|wow|great)\b/.test(lower)) return { text: "Any time. Shall we send another?", lines: ["Send 1 USDC to @kola"] };
  return { open: true, text: "I didn’t catch a payment in that. Tell me who and how much, or pick one:", lines: TRY };
}
