/**
 * Circle's Fast Transfer charges a published rate, rounded down to one millionth
 * of a USDC, and takes it from the burned amount. Burning the recipient's amount
 * plus that exact fee delivers the exact amount.
 */
export const FAST_FEE_LABEL = "Circle fast fee";
/** One millionth of a USDC of room in the cap, so rounding can never slow a payment. Circle still charges only its rate. */
export const FAST_FEE_HEADROOM = 1n;

const SCALE = 1_000_000_000n;

function scaledRate(bps: string): bigint | null {
  const match = /^(0|[1-9]\d{0,3})(?:\.(\d{1,9}))?$/.exec(bps);
  if (!match) return null;
  return BigInt(match[1]!) * SCALE + BigInt((match[2] ?? "").padEnd(9, "0"));
}

/** The fee, in atomic USDC, that makes `deliver` arrive exactly. Null when the rate or amount cannot support it. */
export function fastFeeFor(deliver: bigint, bps: string): bigint | null {
  const rate = scaledRate(bps);
  if (rate === null || rate <= 0n || deliver <= 0n || rate >= 1_000n * SCALE) return null;
  const charged = (burn: bigint) => (burn * rate) / (10_000n * SCALE);
  let burn = deliver + charged(deliver);
  for (let step = 0; step < 4 && burn - charged(burn) < deliver; step += 1) burn += deliver - (burn - charged(burn));
  const fee = charged(burn);
  return burn - fee === deliver && fee > 0n ? fee : null;
}

/** A review is fast only when the server quoted a Circle fee for it. */
export function isFastReview(review: { readonly fees: readonly { readonly kind: string; readonly label: string; readonly amount: string }[] }): boolean {
  return review.fees.some((fee) => fee.kind === "provider" && fee.label === FAST_FEE_LABEL && /[1-9]/.test(fee.amount));
}
