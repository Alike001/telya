import { useSyncExternalStore } from "react";
import { Keypair } from "@stellar/stellar-sdk";

const KEY = "telya.demo.v1";
export type DemoSent = { readonly hash: string; readonly to: string; readonly amount: string; readonly at?: string; readonly agent?: boolean };
export type DemoPass = { readonly account: string; readonly owner: string; readonly agent: string; readonly ruleId: number; readonly limit: string; readonly spent: string };
export type DemoPerson = { readonly name: string; readonly address: string };
export type Demo = { readonly you: string; readonly kola: string; readonly sent: readonly DemoSent[]; readonly people: readonly DemoPerson[]; readonly pass: DemoPass | null; readonly got: readonly { readonly amount: string; readonly at: string }[]; readonly linked: boolean; readonly welcomed: boolean };

let memory: Demo | null = null;
const listeners = new Set<() => void>();

function read(): Demo {
  let value: Partial<Demo> = {};
  try { value = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<Demo> ?? {}; } catch { /* a fresh demo is made */ }
  const seed = (secret: unknown) => { try { return Keypair.fromSecret(String(secret)).secret(); } catch { return Keypair.random().secret(); } };
  return { you: seed(value.you), kola: seed(value.kola), sent: Array.isArray(value.sent) ? value.sent : [], people: Array.isArray(value.people) ? value.people : [],
    pass: value.pass && typeof value.pass.agent === "string" ? value.pass : null, got: Array.isArray(value.got) ? value.got : [], linked: value.linked === true, welcomed: value.welcomed === true };
}

export function demo(): Demo { return memory ??= read(); }
export function changeDemo(change: Partial<Demo>): Demo {
  memory = { ...demo(), ...change };
  try { window.localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* lasts for this visit */ }
  for (const listener of listeners) listener();
  return memory;
}
export function recordSent(sent: DemoSent): void { changeDemo({ sent: [{ ...sent, at: new Date().toISOString() }, ...demo().sent].slice(0, 40) }); }
export function useDemo(): Demo | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, demo, () => null);
}

/** A person's public Stellar address, or null when nobody payable has that name. */
export async function findUsername(name: string): Promise<string | null> {
  const response = await fetch(`/api/pay-target?username=${encodeURIComponent(name)}`, { cache: "no-store" });
  if (!response.ok) throw new Error("I can’t look up usernames just now. Please try again in a moment.");
  const value = await response.json() as { found?: unknown; address?: unknown };
  return value.found === true && typeof value.address === "string" ? value.address : null;
}

export async function savePerson(input: string): Promise<string> {
  const name = input.trim().replace(/^@/, "").toLowerCase();
  if (name === "kola") return "Kola is already here. He’s your demo friend.";
  if (!/^[a-z0-9_]{3,30}$/.test(name)) throw new Error("A username is 3 to 30 letters, numbers or underscores.");
  const address = await findUsername(name);
  if (!address) throw new Error(`Nobody called @${name} can be paid yet. They need a Telya account first, but you can pay them by link now.`);
  changeDemo({ people: [{ name, address }, ...demo().people.filter((person) => person.name !== name)].slice(0, 30) });
  return `@${name} is saved.`;
}

export function recordGot(amount: string): void { changeDemo({ got: [{ amount, at: new Date().toISOString() }, ...demo().got].slice(0, 40) }); }

/** New accounts for the next person on this device. Unclaimed links keep their own keys and stay. */
export function restartDemo(): void {
  changeDemo({ you: Keypair.random().secret(), kola: Keypair.random().secret(), sent: [], got: [], people: [], pass: null, linked: false, welcomed: false });
}
