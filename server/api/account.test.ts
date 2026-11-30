import { describe, expect, it, vi } from "vitest";
import { AuthenticationError } from "../auth/privy.ts";
import { createAccountHandler } from "./account.ts";

const user = { id: "u1", privyUserId: "did", sessionId: "s", expiresAt: new Date("2030-01-01") };
const get = () => new Request("https://telya.test/api/account?user=someone-else");

describe("account summary", () => {
  it("reads only the authenticated user", async () => {
    const read = vi.fn().mockResolvedValue({ username: "ada", stellarAddress: "CABC", baseAddress: null });
    const response = await createAccountHandler({ authenticate: async () => user, read })(get());
    expect(read).toHaveBeenCalledWith("u1");
    await expect(response.json()).resolves.toEqual({ account: { username: "ada", stellarAddress: "CABC", baseAddress: null } });
  });

  it("refuses an anonymous caller", async () => {
    const read = vi.fn();
    const response = await createAccountHandler({
      authenticate: async () => { throw new AuthenticationError(); }, read,
    })(get());
    expect(response.status).toBe(401);
    expect(read).not.toHaveBeenCalled();
  });

  it("never reports an outage as a new account", async () => {
    const response = await createAccountHandler({
      authenticate: async () => user, read: async () => { throw new Error("db"); },
    })(get());
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("stellarAddress");
  });
});
