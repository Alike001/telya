/** Show one payment in Activity, with its steps and receipt. */
export function openPayment(id: string): void {
  window.location.hash = "activity";
  window.dispatchEvent(new CustomEvent("telya:open-payment", { detail: id }));
}
