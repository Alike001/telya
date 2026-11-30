export type AccountSummary = {
  readonly username: string | null;
  readonly stellarAddress: string | null;
  readonly baseAddress: string | null;
};

export function parseAccountSummary(value: unknown): AccountSummary | null {
  const account = value && typeof value === "object" ? (value as { account?: unknown }).account : null;
  if (!account || typeof account !== "object") return null;
  const { username, stellarAddress, baseAddress = null } = account as Record<string, unknown>;
  if (!(username === null || (typeof username === "string" && /^[a-z0-9_]{3,30}$/.test(username)))) return null;
  if (!(stellarAddress === null || (typeof stellarAddress === "string" && /^C[A-Z2-7]{55}$/.test(stellarAddress)))) return null;
  if (!(baseAddress === null || (typeof baseAddress === "string" && /^0x[0-9a-f]{40}$/i.test(baseAddress)))) return null;
  return { username, stellarAddress, baseAddress };
}

/** Where a signed-in person continues. An unknown account must never reach account creation. */
export function nextOnboardingStep(account: AccountSummary | null): "unavailable" | "returning" | "username" {
  if (!account) return "unavailable";
  return account.stellarAddress ? "returning" : "username";
}

/** Passkeys fail with browser jargon; say what happened and what to do. */
export function passkeyMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";
  if (name === "NotAllowedError" || /not allowed|timed out|denied permission/i.test(message)) {
    return "No passkey was approved. If this account was made on another device or web address, its passkey may not be available here.";
  }
  return message || "The passkey step did not finish. Please try again.";
}
