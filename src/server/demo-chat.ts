import type { ReplyTurn } from "../../server/ai/reply.ts";

const MINUTE = 60_000;

/** Visitors may ask anything. The model only talks: it has no account, tools or money facts. Limits are per server instance. */
export function createDemoChatHandler(reply: (turns: readonly ReplyTurn[]) => Promise<string | null>, now: () => number = Date.now) {
  const seen = new Map<string, number[]>();
  let all: number[] = [];
  return async function handle(request: Request): Promise<Response> {
    const send = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
    const origin = request.headers.get("origin");
    if (origin && !URL.canParse(origin)) return send({ text: null }, 403);
    if (origin && origin !== new URL(request.url).origin && new URL(origin).host !== request.headers.get("host")) return send({ text: null }, 403);
    const who = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const at = now();
    const mine = (seen.get(who) ?? []).filter((time) => at - time < MINUTE);
    all = all.filter((time) => at - time < MINUTE);
    if (mine.length >= 8 || all.length >= 40) return send({ text: null }, 429);
    if (seen.size > 2_000) seen.clear();
    seen.set(who, [...mine, at]);
    all.push(at);
    let turns: ReplyTurn[];
    try {
      const raw = await request.text();
      if (raw.length > 6_000) return send({ text: null }, 413);
      const value = (JSON.parse(raw) as { turns?: unknown }).turns;
      if (!Array.isArray(value)) return send({ text: null }, 400);
      turns = value.slice(-6).flatMap((turn) => turn && typeof turn.content === "string" && (turn.role === "user" || turn.role === "assistant")
        ? [{ role: turn.role as "user" | "assistant", content: turn.content.slice(0, 500) }] : []);
    } catch {
      return send({ text: null }, 400);
    }
    if (turns.at(-1)?.role !== "user" || !turns.at(-1)!.content.trim()) return send({ text: null }, 400);
    return send({ text: await reply([{ role: "user", content: "(I am a visitor using the demo wallet with no account. It has real test USDC on Stellar.)" }, ...turns]) });
  };
}
