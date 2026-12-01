import { describe, expect, it } from "vitest";
import { fastFeeFor, isFastReview } from "./circle-fast";

describe("Circle fast fee", () => {
  // Burn, rate and fee of public Fast Transfers read from Circle's API on December 1, 2026.
  it.each([
    [2_000_000n, "1.3", 260n], [1_000_000n, "1.3", 130n], [100_015_601n, "1.3", 13_002n], [2_000_313n, "1.3", 260n],
    [100_016n, "1.3", 13n], [150_024n, "1.3", 19n], [1_122_942n, "1.3", 145n], [400_014n, "0.325", 13n], [9_950_000n, "0.325", 323n],
  ])("reproduces what Circle charged on a burn of %s", (burn, bps, fee) => {
    // Two burns can deliver the same amount; the smaller is chosen, never a larger one.
    const chosen = fastFeeFor(burn - fee, bps)!;
    expect(chosen === fee || chosen === fee - 1n).toBe(true);
  });

  it("delivers the exact amount for every size", () => {
    for (let deliver = 7_700n; deliver < 3_000_000n; deliver += 7_919n) {
      const fee = fastFeeFor(deliver, "1.3")!;
      const burn = deliver + fee;
      expect(burn - (burn * 13n) / 100_000n).toBe(deliver);
    }
  });

  it("refuses a rate or amount it cannot price exactly", () => {
    for (const bps of ["0", "", "-1", "abc", "1000", "1e3"]) expect(fastFeeFor(1_000_000n, bps)).toBeNull();
    expect(fastFeeFor(0n, "1.3")).toBeNull();
    expect(fastFeeFor(100n, "1.3")).toBeNull();
  });

  it("recognises fast only from the server's quoted fee", () => {
    const fee = (label: string, amount: string) => ({ fees: [{ kind: "provider", label, amount }] });
    expect(isFastReview(fee("Circle fast fee", "0.00013"))).toBe(true);
    expect(isFastReview(fee("Circle fast fee", "0.000"))).toBe(false);
    expect(isFastReview(fee("Circle CCTP Standard fee", "0"))).toBe(false);
  });
});
