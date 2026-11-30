import { StrKey } from "@stellar/stellar-sdk";

import { getSqlClient } from "../db/client.ts";

/**
 * Link an account this person just deployed through their own one-use
 * authorization. An address that already belongs to someone else is never moved.
 */
export async function bindDeployedStellarWallet(userId: string, contractId: string): Promise<void> {
  if (!StrKey.isValidContract(contractId)) throw new Error("Deployed account address is invalid");
  const sql = getSqlClient();
  const rows = await sql`
    INSERT INTO wallets (user_id, network, address, normalized_address, verification_status, verified_at)
    VALUES (${userId}::uuid, 'stellar', ${contractId}, ${contractId}, 'verified', now())
    ON CONFLICT (network, normalized_address) DO UPDATE SET
      verification_status = 'verified', verified_at = COALESCE(wallets.verified_at, now())
    WHERE wallets.user_id = EXCLUDED.user_id
    RETURNING id
  `;
  if (!rows[0]) throw new Error("Deployed account belongs to another person");
}
