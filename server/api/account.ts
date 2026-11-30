import { authenticateRequest } from "../auth/privy.ts";
import { getSqlClient } from "../db/client.ts";
import { createAuthenticatedHandler, jsonResponse } from "./http.ts";
import type { AuthenticateRequest } from "./http.ts";

export type AccountSummary = {
  readonly username: string | null;
  readonly stellarAddress: string | null;
  readonly baseAddress: string | null;
};

async function readAccount(userId: string): Promise<AccountSummary> {
  const sql = getSqlClient();
  const rows = await sql`
    SELECT
      (SELECT username_normalized FROM username_registry
        WHERE user_id = ${userId}::uuid AND status = 'active' LIMIT 1) AS username,
      (SELECT address FROM wallets
        WHERE user_id = ${userId}::uuid AND network = 'stellar' AND verification_status = 'verified'
        ORDER BY created_at DESC, id LIMIT 1) AS stellar_address,
      (SELECT address FROM wallets
        WHERE user_id = ${userId}::uuid AND network = 'base' AND verification_status = 'verified'
        ORDER BY created_at DESC, id LIMIT 1) AS base_address
  `;
  return {
    username: typeof rows[0]?.username === "string" ? rows[0].username : null,
    stellarAddress: typeof rows[0]?.stellar_address === "string" ? rows[0].stellar_address : null,
    baseAddress: typeof rows[0]?.base_address === "string" ? rows[0].base_address : null,
  };
}

/** What this signed-in person already owns. It never accepts an identity from the browser. */
export function createAccountHandler(options: {
  readonly authenticate?: AuthenticateRequest;
  readonly read?: typeof readAccount;
} = {}) {
  return createAuthenticatedHandler(
    options.authenticate ?? authenticateRequest,
    async (request, user) => {
      if (request.method !== "GET") return jsonResponse({ error: "method_not_allowed" }, 405);
      try {
        return jsonResponse({ account: await (options.read ?? readAccount)(user.id) });
      } catch {
        return jsonResponse({ error: "account_unavailable" }, 503);
      }
    },
    () => null,
  );
}
