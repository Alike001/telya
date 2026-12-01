/** A shareable "pay me" link. It holds only public details and moves nothing by itself. */
export type PayRequest = { readonly to: string; readonly amount: string; readonly from: "stellar" | "base" | null; readonly on: "stellar" | "base" | null };

const AMOUNT = /^(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?$/;
const network = (value: string | null | undefined) => value === "stellar" || value === "base" ? value : null;

export function readPayRequest(params: URLSearchParams): PayRequest | null {
  const raw = (params.get("to") ?? "").trim();
  const to = /^(?:[GC][A-Z2-7]{55}|0x[0-9a-fA-F]{40})$/.test(raw) ? raw : raw.replace(/^@/, "").toLowerCase();
  const amount = params.get("amount") ?? "";
  if (!/^(?:[GC][A-Z2-7]{55}|0x[0-9a-fA-F]{40}|[a-z0-9_]{3,30})$/.test(to) || !AMOUNT.test(amount) || !(Number(amount) > 0)) return null;
  return { to, amount, from: network(params.get("from")), on: network(params.get("on")) };
}

export function payRequestPath(request: { readonly to: string; readonly amount: string; readonly from?: string | null; readonly on?: string | null }): string {
  const params = new URLSearchParams({ to: request.to.replace(/^@/, ""), amount: request.amount });
  if (network(request.from)) params.set("from", request.from!);
  if (network(request.on)) params.set("on", request.on!);
  return `/pay?${params}`;
}

export function payRequestDraft(request: PayRequest): string {
  const name = /^[a-z0-9_]{3,30}$/.test(request.to) ? `@${request.to}` : request.to;
  const label = { stellar: "Stellar", base: "Base" };
  return `Send ${request.amount} USDC${request.from ? ` from ${label[request.from]}` : ""} to ${name}${request.on ? ` on ${label[request.on]}` : ""}`;
}

const EMAIL = /[A-Z0-9._%+-]{1,64}@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/i;

export type Ask =
  | { readonly kind: "email"; readonly email: string; readonly amount: string | null }
  | { readonly kind: "request"; readonly amount: string | null; readonly people: number };

/** Two things a payment sentence can't say: pay an email address, and ask to be paid. */
export function readAsk(text: string): Ask | null {
  const plain = text.trim();
  const email = EMAIL.exec(plain)?.[0];
  if (email && plain.match(new RegExp(EMAIL.source, "gi"))!.length === 1 && /\b(?:send|pay|give|transfer|invite|add)\b/i.test(plain)) {
    const rest = plain.replace(email, " ");
    const amounts = rest.match(/(?<![\d.,-])\d+(?:\.\d{1,6})?(?![\d.,])/g) ?? [];
    // A minus sign, two figures or a Base source is not guessed at.
    if (/-\s*\d/.test(rest) || amounts.length > 1 || /\bbase\b/i.test(rest)) return null;
    return { kind: "email", email: email.toLowerCase(), amount: amounts[0] && Number(amounts[0]) > 0 ? amounts[0] : null };
  }
  const split = /^(?:please\s+)?split\s+\$?(\d+(?:\.\d{1,6})?)\s*(?:usdc|dollars?|bucks)?\s+(?:between|among|with|by|across|for)\s+(\d{1,2})\b/i.exec(plain);
  if (split && Number(split[1]) > 0 && Number(split[2]) >= 2 && Number(split[2]) <= 50) return { kind: "request", amount: split[1]!, people: Number(split[2]) };
  const request = /^(?:please\s+)?(?:request|ask for|charge|invoice)\s+(?:me\s+)?\$?(\d+(?:\.\d{1,6})?)/i.exec(plain);
  if (request && Number(request[1]) > 0) return { kind: "request", amount: request[1]!, people: 1 };
  return /^(?:please\s+)?(?:request (?:money|usdc|a payment|payment)|get paid|split (?:a |the )?bill|make (?:me )?a (?:payment request|qr code))\b/i.test(plain) ? { kind: "request", amount: null, people: 1 } : null;
}

/** An equal share, in exact millionths. Any remainder stays with the person asking. */
export function shareOf(amount: string, people: number): string {
  const [whole = "0", part = ""] = amount.split(".");
  const each = BigInt(whole + part.padEnd(6, "0")) / BigInt(people);
  return `${each / 1_000_000n}.${(each % 1_000_000n).toString().padStart(6, "0")}`.replace(/\.?0+$/, "") || "0";
}
