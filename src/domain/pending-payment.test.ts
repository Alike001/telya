import { expect, it } from "vitest";
import { addAmounts, asksForWaitingPayment, displayAmount, displayFee, isActionable, journeyStops, stopsReached, suggestUsername } from "./pending-payment";

const now = Date.parse("2026-11-30T12:00:00Z");
const base = { status: "awaiting_confirmation", routeId: "base_to_base", sourceTransactionHash: null, destinationTransactionHash: null, createdAt: "2026-11-30T11:30:00Z" };

it("trims only what carries no value", () => {
  expect(displayAmount("10.000000000000000000")).toBe("10");
  expect(displayAmount("0.100000000000000000")).toBe("0.1");
  expect(displayAmount("100")).toBe("100");
});

it("brings back only a payment that can still be acted on", () => {
  expect(isActionable(base, now)).toBe(true);
  const recent = { ...base, status: "authorized", createdAt: new Date(now - 20 * 60_000).toISOString() };
  expect(isActionable(recent, now)).toBe(true);
  expect(isActionable({ ...recent, createdAt: new Date(now - 31 * 60_000).toISOString() }, now)).toBe(false);
  expect(isActionable({ ...base, status: "authorized", routeId: "stellar_to_stellar" }, now)).toBe(false);
  expect(isActionable({ ...base, routeId: "stellar_to_base" }, now)).toBe(false);
  expect(isActionable({ ...base, destinationTransactionHash: "0x1" }, now)).toBe(false);
  expect(isActionable({ ...base, createdAt: "2026-11-27T11:30:00Z" }, now)).toBe(false);
  for (const status of ["submitted", "completed", "failed"]) expect(isActionable({ ...base, status }, now)).toBe(false);
});

it.each(["how do i approve", "lets pay now", "let's do it", "it is not opening in the chat how do i open it", "show me the approve screen", "where is the review card", "the approve button is not showing", "pay now", "I want to approve it"])(
  "understands %s as a request to see the card", (text) => expect(asksForWaitingPayment(text)).toBe(true));
it.each(["send 5 usdc to @ada", "what can you do", "pay @ada 5 USDC", "how do agent passes work", "check my balance"])(
  "does not mistake %s", (text) => expect(asksForWaitingPayment(text)).toBe(false));

it("reaches the last stop only when delivery is verified", () => {
  for (const direct of [true, false]) {
    const stops = journeyStops("base", direct ? "base" : "stellar");
    expect(stopsReached("completed", direct)).toBe(stops.length);
    for (const status of ["authorized", "submitted", "source_confirmed", "awaiting_attestation", "destination_submitted", "destination_confirmed", "recipient_verified", "failed", "other"]) {
      expect(stopsReached(status, direct)).toBeLessThan(stops.length);
    }
  }
});

it("suggests a valid username", () => {
  expect(suggestUsername("Ada.Obi+x@mail.com")).toBe("ada_obi");
  expect(suggestUsername("a@b.c")).toBe("");
  expect(suggestUsername(null)).toBe("");
});

it("shows a tiny fee as tiny, and never as free", () => {
  expect(displayFee("0.000000272634", "ETH")).toBe("Under 0.0001 ETH");
  expect(displayFee("0.0021", "ETH")).toBe("0.0021 ETH");
  expect(displayFee("0.050000", "USDC")).toBe("0.05 USDC");
});

it("adds balances exactly", () => {
  expect(addAmounts(["0.1", "0.2"])).toBe("0.3");
  expect(addAmounts(["19.8900001", "30.127251"])).toBe("50.0172511");
  expect(addAmounts(["0", "0"])).toBe("0");
});
