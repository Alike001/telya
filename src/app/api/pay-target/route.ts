import "server-only";

import { getSqlClient } from "../../../../server/db/client";

export const dynamic = "force-dynamic";

const seen = new Map<string, { count: number; since: number }>();

/** A username is made to be paid, so its public Stellar address may be read. Nothing else about the person is. */
export async function GET(request: Request): Promise<Response> {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
  const who = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const entry = seen.get(who);
  if (entry && now - entry.since < 60_000) {
    entry.count += 1;
    if (entry.count > 30) return reply({ error: "slow_down" }, 429);
  } else {
    if (seen.size > 5_000) seen.clear();
    seen.set(who, { count: 1, since: now });
  }
  const name = (new URL(request.url).searchParams.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(name)) return reply({ found: false });
  try {
    const rows = await getSqlClient()`
      SELECT w.address FROM username_registry ur JOIN wallets w ON w.user_id = ur.user_id AND w.network = 'stellar' AND w.verification_status = 'verified'
      WHERE ur.username_normalized = ${name} AND ur.status = 'active'
      ORDER BY w.created_at DESC, w.id DESC LIMIT 1`;
    return reply(rows[0] ? { found: true, username: name, address: String(rows[0].address) } : { found: false });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
