export const DRAFT_KEY = "telya.draft";

/** Only ever return to a page inside Telya. */
export function safeNext(value: string | null | undefined): string {
  return value && /^\/(?:app|onboarding|docs|claim|connect)(?:[/?#][A-Za-z0-9_\-/?=&#.%]*)?$/.test(value) ? value : "/app";
}

export function signInPath(next: string): string {
  return `/signin?next=${encodeURIComponent(safeNext(next))}`;
}

/** Keep what a guest typed so signing in does not cost them their words. */
export function goToSignIn(draft?: string) {
  try {
    if (draft?.trim()) window.sessionStorage.setItem(DRAFT_KEY, draft.trim().slice(0, 200));
  } catch { /* the draft is a convenience */ }
  window.location.assign(signInPath(`${window.location.pathname}${window.location.hash}`));
}

const GO_KEY = "telya.draft.go";

/** Someone pressed Pay on a payment page, so show them the card. It is still only a review: nothing is approved. */
export function leaveDraftToReview(draft: string): boolean {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, draft.trim().slice(0, 200));
    window.sessionStorage.setItem(GO_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

/** True once, and only for the draft left with it. */
export function takeReview(): boolean {
  try {
    const go = window.sessionStorage.getItem(GO_KEY) === "1";
    window.sessionStorage.removeItem(GO_KEY);
    return go;
  } catch {
    return false;
  }
}

export function takeDraft(): string | null {
  try {
    const draft = window.sessionStorage.getItem(DRAFT_KEY);
    window.sessionStorage.removeItem(DRAFT_KEY);
    return draft;
  } catch {
    return null;
  }
}
