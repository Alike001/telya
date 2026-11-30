/**
 * Stellar to Base is closed by default. Circle's forwarding fee is settled at
 * attestation, so the exact reviewed payout cannot yet be promised. Reading and
 * reconciling an already submitted payment is deliberately unaffected.
 */
export function stellarToBaseEnabled(): boolean {
  return process.env.FEATURE_STELLAR_TO_BASE === "enabled";
}

export const STELLAR_TO_BASE_UNAVAILABLE =
  "Sending from Stellar to Base isn't available yet. No transaction was submitted.";
