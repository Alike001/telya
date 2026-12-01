import { expect, it } from "vitest";
import { explainAgentRefusal } from "./agent-error";

it.each([
  ["Transaction simulation failed: HostError: Error(Contract, #10)", /enough USDC/],
  ["Transaction simulation failed: HostError: Error(Contract, #3221)", /more than the pass has left/],
  ["HostError: Error(Contract, #9999)", /Stellar refused/],
])("explains %s without jargon", (message, expected) => {
  const text = explainAgentRefusal(message);
  expect(text).toMatch(expected);
  expect(text).toMatch(/Nothing moved/);
  expect(text).not.toMatch(/HostError|#|simulation/);
});

it("leaves an ordinary message alone", () => {
  expect(explainAgentRefusal("This payment is not ready.")).toBe("This payment is not ready.");
});
