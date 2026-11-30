import { getSqlClient } from "../db/client.ts";
import { jsonResponse } from "./http.ts";

export type StatusCheck = { readonly id: string; readonly ok: boolean; readonly ms: number };
type Probe = () => Promise<boolean>;

async function timed(id: string, probe: Probe): Promise<StatusCheck> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), 6_000); });
  const ok = await Promise.race([probe().catch(() => false), limit]);
  clearTimeout(timer);
  return { id, ok, ms: Date.now() - started };
}

async function post(url: string | undefined, method: string): Promise<Response> {
  if (!url) throw new Error("unconfigured");
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method }),
    signal: AbortSignal.timeout(5_500),
  });
}

const probes: Readonly<Record<string, Probe>> = {
  records: async () => Number((await getSqlClient()`SELECT 1 AS ok`)[0]?.ok) === 1,
  stellar: async () => {
    const body = await (await post(process.env.STELLAR_RPC_URL, "getHealth")).json() as { result?: { status?: string } };
    return body.result?.status === "healthy";
  },
  base: async () => {
    const body = await (await post(process.env.BASE_SEPOLIA_RPC_URL, "eth_chainId")).json() as { result?: string };
    return body.result === "0x14a34";
  },
  circle: async () => (await fetch("https://iris-api-sandbox.circle.com/v2/burn/USDC/fees/6/27", {
    signal: AbortSignal.timeout(5_500),
  })).ok,
  assistant: async () => {
    const key = process.env.GROQ_API_KEY?.trim();
    if (!key) return false;
    return (await fetch("https://api.groq.com/openai/v1/models", {
      headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5_500),
    })).ok;
  },
};

/** Public and read-only. Results are shared for a minute so visitors cannot hammer providers. */
export function createStatusHandler(checks: Readonly<Record<string, Probe>> = probes, now = Date.now) {
  let cached: { at: number; result: Promise<readonly StatusCheck[]> } | null = null;
  return async function status(): Promise<Response> {
    if (!cached || now() - cached.at > 60_000) {
      cached = { at: now(), result: Promise.all(Object.entries(checks).map(([id, probe]) => timed(id, probe))) };
    }
    return jsonResponse({ checkedAt: new Date(cached.at).toISOString(), checks: await cached.result });
  };
}
