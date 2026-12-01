import type { AuthenticatedUser } from "../auth/privy.ts";
import { getSqlClient } from "../db/client.ts";

/** Exact verified totals. Moving money between your own accounts is neither in nor out. */
export async function summarizePayments(user: Pick<AuthenticatedUser, "id">, days: 7 | 30) {
  const rows = await getSqlClient()`
    WITH mine AS (
      SELECT network, lower(address) AS address FROM wallets
      WHERE user_id = ${user.id}::uuid AND verification_status = 'verified'
    ), done AS (
      SELECT p.user_id = ${user.id}::uuid AS outgoing, p.verified_recipient_amount AS amount,
        EXISTS (SELECT 1 FROM mine m WHERE m.network = p.destination_network
          AND m.address = lower(p.verified_recipient_address)) AS to_me
      FROM payments p
      WHERE p.status = 'completed' AND p.recipient_verified_at >= now() - make_interval(days => ${days}::int)
        AND (p.user_id = ${user.id}::uuid OR EXISTS (SELECT 1 FROM mine m
          WHERE m.network = p.destination_network AND m.address = lower(p.verified_recipient_address)))
    )
    SELECT COALESCE(sum(amount) FILTER (WHERE outgoing AND NOT to_me), 0)::text AS sent,
      COALESCE(sum(amount) FILTER (WHERE NOT outgoing AND to_me), 0)::text AS received,
      count(*) FILTER (WHERE outgoing AND NOT to_me)::int AS sent_count,
      count(*) FILTER (WHERE NOT outgoing AND to_me)::int AS received_count
    FROM done`;
  const row = rows[0]!;
  return { days, sent: String(row.sent), received: String(row.received), sentCount: Number(row.sent_count), receivedCount: Number(row.received_count) };
}
