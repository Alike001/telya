import { getDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { expect, it } from "vitest";

import "./client.ts";

it("allows slow but healthy links to reach the database", () => {
  expect(getDefaultAutoSelectFamilyAttemptTimeout()).toBeGreaterThanOrEqual(2_500);
});
