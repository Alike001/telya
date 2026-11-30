import { expect, it } from "vitest";
import { safeNext, signInPath } from "./sign-in";

it("returns only inside Telya", () => {
  expect(safeNext("/app#agent-pass")).toBe("/app#agent-pass");
  expect(safeNext("/onboarding")).toBe("/onboarding");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil", "/apple", "javascript:alert(1)", "", null]) {
    expect(safeNext(bad)).toBe("/app");
  }
  expect(signInPath("//evil.example")).toBe("/signin?next=%2Fapp");
});
