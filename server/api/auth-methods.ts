import { jsonResponse } from "./http.ts";

/** Which public sign-in choices the identity provider has switched on. */
export function createAuthMethodsHandler(fetchImpl: typeof fetch = fetch, now = Date.now) {
  let cached: { at: number; value: { google: boolean; wallet: boolean } } | null = null;
  return async function handler(): Promise<Response> {
    if (cached && now() - cached.at < 300_000) return jsonResponse(cached.value);
    const id = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
    if (!id) return jsonResponse({ google: false, wallet: false });
    try {
      const response = await fetchImpl(`https://auth.privy.io/api/v1/apps/${encodeURIComponent(id)}`, {
        headers: { "privy-app-id": id }, signal: AbortSignal.timeout(5_000),
      });
      const body = await response.json() as Record<string, unknown>;
      if (!response.ok) throw new Error();
      cached = { at: now(), value: { google: body.google_oauth === true, wallet: body.wallet_auth === true } };
      return jsonResponse(cached.value);
    } catch {
      return jsonResponse({ google: false, wallet: false });
    }
  };
}
