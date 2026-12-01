/**
 * Conversational text must never look like a record of money. Balances, stages
 * and addresses come only from verified data, so a reply containing one is dropped.
 * So is a promise to show a card, because only real preparation shows one.
 */
export function hasUnsafeClaim(text: string): boolean {
  return /0x[0-9a-f]{6,}/i.test(text) ||
    /\b[GC][A-Z2-7]{20,}\b/.test(text) ||
    /\b[0-9a-f]{32,}\b/i.test(text) ||
    /https?:\/\//i.test(text) ||
    /\b(?:i(?:'ve|’ve| have| just)?|we(?:'ve|’ve| have)?) (?:already )?(?:sent|paid|transferred|approved|completed|submitted|moved|signed)\b/i.test(text) ||
    /\b(?:payment|transfer|transaction|money|usdc)\b[^.?!]{0,30}\b(?:has been|was|is now|is being|have been) (?:sent|paid|delivered|completed|approved|submitted|processed|confirmed)\b/i.test(text) ||
    /\b(?:your|you have|you've got|you’ve got|you hold)\b[^.?!]{0,24}\b(?:balance|account)?\b[^.?!]{0,12}\d[\d.,]*\s*(?:usdc|dollars|usd|xlm|eth)\b/i.test(text) ||
    /\b(?:i(?:'ll|’ll| will| can now)|let me)\b[^.?!]{0,40}\b(?:show|bring|open|prepare|pull|display)\b[^.?!]{0,30}\b(?:card|review)\b/i.test(text) ||
    /\b(?:seed phrase|private key|recovery phrase)\s*(?:is|:)\s*\S/i.test(text);
}

/** A spoken or typed "yes" is never an approval. */
export function isBareApproval(text: string): boolean {
  return /^(?:yes|yeah|yep|yup|ok|okay|sure|confirm|confirmed|approve|approved|go ahead|do it|send it|pay it|proceed)(?:[\s,]+(?:please|now|confirm|approve|send it|go ahead|do it|that|it))*[.!]*$/i.test(text.trim());
}
