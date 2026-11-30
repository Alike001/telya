import { randomBytes, randomUUID } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";
import { neon } from "@neondatabase/serverless";
import { expect, it } from "vitest";
import { bindDeployedStellarWallet } from "./deployed.js";

it("rejects a malformed address", async () => {
  await expect(bindDeployedStellarWallet(randomUUID(), "CBAD")).rejects.toThrow("invalid");
});

it.skipIf(!process.env.DATABASE_URL)("links a deployed account once and never moves it to another person", async () => {
  const sql = neon(process.env.DATABASE_URL!);
  const owner = randomUUID(), other = randomUUID(), account = StrKey.encodeContract(randomBytes(32));
  try {
    await sql`INSERT INTO users (id, privy_did) VALUES
      (${owner}::uuid, ${`did:privy:${owner}`}), (${other}::uuid, ${`did:privy:${other}`})`;
    await bindDeployedStellarWallet(owner, account);
    await bindDeployedStellarWallet(owner, account);
    await expect(bindDeployedStellarWallet(other, account)).rejects.toThrow("another person");
    const rows = await sql`SELECT user_id, verification_status FROM wallets WHERE normalized_address = ${account}`;
    expect(rows).toEqual([{ user_id: owner, verification_status: "verified" }]);
  } finally {
    await sql`DELETE FROM wallets WHERE user_id IN (${owner}::uuid, ${other}::uuid)`;
    await sql`DELETE FROM users WHERE id IN (${owner}::uuid, ${other}::uuid)`;
  }
}, 30_000);
