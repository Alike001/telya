const ONES: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NUMBER = [...Object.keys(ONES), ...Object.keys(TENS), "point"].join("|");

/** Only a plain, complete number is converted. Anything else is left as it was said. */
function numberWords(words: string): string | null {
  const [whole = "", ...rest] = words.toLowerCase().split(/\s*\bpoint\b\s*/);
  if (rest.length > 1) return null;
  const parts = whole.split(/[\s-]+/).filter(Boolean);
  let value: number;
  if (parts.length === 0 && rest.length === 1) value = 0;
  else if (parts.length === 1 && parts[0]! in ONES) value = ONES[parts[0]!]!;
  else if (parts.length === 1 && parts[0]! in TENS) value = TENS[parts[0]!]!;
  else if (parts.length === 2 && parts[0]! in TENS && (ONES[parts[1]!] ?? 0) >= 1 && ONES[parts[1]!]! <= 9) value = TENS[parts[0]!]! + ONES[parts[1]!]!;
  else return null;
  if (rest.length === 0) return String(value);
  const digits = rest[0]!.split(/[\s-]+/).filter(Boolean).map((word) => ONES[word]);
  return digits.length > 0 && digits.every((digit) => digit !== undefined && digit <= 9) ? `${value}.${digits.join("")}` : null;
}

const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

function distance(left: string, right: string): number {
  let row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= right.length; j += 1) {
      next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (left[i - 1] === right[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[right.length]!;
}

/** Speech writes "web ghost" for webghost and "one USDC" for 1 USDC. */
function words(text: string): string {
  const sentences = text.trim().split(/(?<=[.!?])\s+/);
  const once = sentences.filter((sentence, index) => index === 0 || letters(sentence) !== letters(sentences[index - 1]!));
  return once.join(" ")
    .replace(/\bu\.?\s*s\.?\s*d\.?\s*c\b\.?/gi, "USDC")
    .replace(/^((?:please|kindly|abeg|can you|could you|i said|i want to|ok(?:ay)?[.,]?)\s+)*sent\b/i, (match) => match.replace(/sent$/i, "send"))
    .replace(new RegExp(`\\b((?:${NUMBER})(?:[\\s-]+(?:${NUMBER}))*)\\s+(USDC|dollars?|usd|bucks)\\b`, "gi"),
      (match, said: string) => { const value = numberWords(said); return value === null ? match : `${value} USDC`; })
    .replace(/\b(\d+(?:\.\d+)?)\s+(?:dollars?|usd|bucks)\b/gi, "$1 USDC")
    .replace(/\b(to|give)\s+at\s+(?=[a-z])/gi, "$1 ");
}

export type Spoken = { readonly text: string; /** A close, unproven match. The person must choose it. */ readonly guess: string | null };

/**
 * Make speech readable before the normal reader sees it. A name is only filled in
 * when the same letters were said; a near miss is offered, never used.
 */
export function readSpoken(said: string, names: readonly string[]): Spoken {
  const text = words(said);
  if (/@/.test(text) || names.length === 0) return { text, guess: null };
  const tokens = [...text.matchAll(/[a-z0-9_]+/gi)];
  let near: { start: number; end: number; name: string; off: number } | null = null;
  let tied = false;
  for (let at = 0; at < tokens.length; at += 1) {
    if (!/^(?:to|give|pay|dash|for)$/i.test(tokens[at]![0])) continue;
    for (let size = 3; size >= 1; size -= 1) {
      const window = tokens.slice(at + 1, at + 1 + size);
      if (window.length < size) continue;
      const heard = letters(window.map((token) => token[0]).join(""));
      const start = window[0]!.index;
      const end = window[size - 1]!.index + window[size - 1]![0].length;
      for (const name of names) {
        const target = letters(name);
        if (target.length >= 3 && heard === target) {
          const same = names.filter((other) => letters(other) === target);
          if (same.length === 1) return { text: `${text.slice(0, start)}@${name}${text.slice(end)}`, guess: null };
        }
        const off = distance(heard, target);
        if (target.length >= 5 && off <= 2) {
          if (!near || off < near.off) { near = { start, end, name, off }; tied = false; }
          else if (off === near.off && near.name !== name) tied = true;
        }
      }
    }
  }
  return { text, guess: near && !tied ? `${text.slice(0, near.start)}@${near.name}${text.slice(near.end)}` : null };
}

/** The one saved person an assistant question is about, so a short answer can complete it. */
export function askedAbout(reply: string, names: readonly string[]): string | null {
  const handles = [...new Set((reply.match(/@[a-z0-9_]{3,30}/gi) ?? []).map((handle) => handle.slice(1).toLowerCase()))];
  return handles.length === 1 && /\?/.test(reply) && /\b(?:how (?:much|many)|amount)\b/i.test(reply) && names.some((name) => name.toLowerCase() === handles[0]) ? handles[0]! : null;
}
