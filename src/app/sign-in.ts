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

export function takeDraft(): string | null {
  try {
    const draft = window.sessionStorage.getItem(DRAFT_KEY);
    window.sessionStorage.removeItem(DRAFT_KEY);
    return draft;
  } catch {
    return null;
  }
}
