import { getDefaultAutoSelectFamilyAttemptTimeout, setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let sqlClient: NeonQueryFunction<false, false> | undefined;

// Node abandons each address after 250ms by default. A normal connection to Neon
// from a distant network can take longer, which surfaced as "fetch failed".
const CONNECT_ATTEMPT_TIMEOUT_MS = 2_500;
if (getDefaultAutoSelectFamilyAttemptTimeout() < CONNECT_ATTEMPT_TIMEOUT_MS) {
  setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_TIMEOUT_MS);
}

/** Server-only Neon client. Keep DATABASE_URL out of client-side bundles. */
export function getSqlClient(): NeonQueryFunction<false, false> {
  if (sqlClient) return sqlClient;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for server database access");
  }

  sqlClient = neon(databaseUrl);
  return sqlClient;
}
