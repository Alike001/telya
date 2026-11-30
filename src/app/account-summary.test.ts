import { expect, it } from "vitest";
import { nextOnboardingStep, parseAccountSummary, passkeyMessage } from "./account-summary";

const C = `C${"A".repeat(55)}`;

it("sends an existing account to sign-in, not creation", () => {
  expect(nextOnboardingStep({ username: "ada", stellarAddress: C, baseAddress: null })).toBe("returning");
  expect(nextOnboardingStep({ username: null, stellarAddress: C, baseAddress: null })).toBe("returning");
  expect(nextOnboardingStep({ username: null, stellarAddress: null, baseAddress: null })).toBe("username");
  expect(nextOnboardingStep(null)).toBe("unavailable");
});

it("rejects a malformed account", () => {
  expect(parseAccountSummary({ account: { username: "ada", stellarAddress: C } })).toEqual({ username: "ada", stellarAddress: C, baseAddress: null });
  for (const bad of [{}, null, { account: { username: "A!", stellarAddress: C } }, { account: { username: null, stellarAddress: "x" } }]) {
    expect(parseAccountSummary(bad)).toBeNull();
  }
});

it("explains an unapproved passkey", () => {
  const error = new Error("The operation either timed out or was not allowed.");
  error.name = "NotAllowedError";
  expect(passkeyMessage(error)).toContain("another device or web address");
});
