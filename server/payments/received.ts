import type { AuthenticatedUser } from "../auth/privy.ts";
import { getSqlClient } from "../db/client.ts";

/** Verified payments to this person, with who sent them. Nothing unfinished is shown. */
export async function listReceivedPayments(user: Pick<AuthenticatedUser, "id">, limit = 20) {
  const rows = await getSqlClient()`
    SELECT p.id, p.source_network, p.destination_network,
      p.verified_recipient_amount, p.destination_transaction_hash, p.recipient_verified_at,
      (SELECT u.username_display FROM username_registry u WHERE u.user_id = p.user_id AND u.status = 'active' LIMIT 1) AS sender
    FROM payments p
    WHERE p.status = 'completed'
      AND p.user_id <> ${user.id}::uuid
      AND p.verified_recipient_amount IS NOT NULL
      AND p.destination_transaction_hash IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM wallets w
        WHERE w.user_id = ${user.id}::uuid AND w.verification_status = 'verified'
          AND w.network = p.destination_network
          AND (w.address = p.verified_recipient_address
            OR (w.network = 'base' AND lower(w.address) = lower(p.verified_recipient_address)))
      )
    ORDER BY p.recipient_verified_at DESC NULLS LAST, p.id DESC
    LIMIT ${limit}`;
  return rows.map((row) => ({
    id: String(row.id),
    sender: typeof row.sender === "string" ? row.sender : null,
    amount: String(row.verified_recipient_amount),
    sourceNetwork: row.source_network,
    network: row.destination_network,
    transactionHash: String(row.destination_transaction_hash),
    at: row.recipient_verified_at ? new Date(String(row.recipient_verified_at)).toISOString() : null,
  }));
}

export type Sibling = { readonly id: string; readonly moved: boolean; readonly authorized: boolean };

/** Fast and Free reviews come from one request. Once one was sent, the other must never be. */
export async function approvedSibling(paymentId: string): Promise<Sibling | null> {
  const rows = await getSqlClient()`
    SELECT s.id, s.status, s.source_transaction_hash, s.destination_transaction_hash
    FROM payments p JOIN payments s
      ON s.intent_message_id = p.intent_message_id AND s.user_id = p.user_id AND s.id <> p.id
    WHERE p.id = ${paymentId}::uuid AND p.intent_message_id IS NOT NULL
      AND (s.source_transaction_hash IS NOT NULL OR s.destination_transaction_hash IS NOT NULL
        OR s.status NOT IN ('created', 'route_resolved', 'awaiting_confirmation', 'failed'))
    ORDER BY (s.source_transaction_hash IS NOT NULL OR s.destination_transaction_hash IS NOT NULL) DESC
    LIMIT 1`;
  const row = rows[0];
  if (!row) return null;
  const moved = row.source_transaction_hash !== null || row.destination_transaction_hash !== null || row.status !== "authorized";
  return { id: String(row.id), moved, authorized: !moved };
}
