"use client";

/** Only fills the composer. Nothing is sent until the person submits and approves it. */
export function prefillPayment(text: string) {
  window.location.hash = "composer";
  // The home view must be visible before its input can take focus.
  setTimeout(() => window.dispatchEvent(new CustomEvent("telya:prefill-payment", { detail: text })), 60);
}
