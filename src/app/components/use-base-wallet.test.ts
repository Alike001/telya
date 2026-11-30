import { expect, it, vi } from "vitest";

vi.mock("@privy-io/react-auth", () => ({ useConnectWallet: vi.fn(), usePrivy: vi.fn(), useWallets: vi.fn() }));
import { soleLinkedWallet } from "./use-base-wallet";

it("links silently only when exactly one wallet is already proved", () => {
  const a = { linked: true, address: "a" }, b = { linked: true, address: "b" }, c = { linked: false, address: "c" };
  expect(soleLinkedWallet([a, c])).toBe(a);
  expect(soleLinkedWallet([c])).toBeNull();
  expect(soleLinkedWallet([a, b])).toBeNull();
  expect(soleLinkedWallet([])).toBeNull();
  const own = { linked: true, address: "p", walletClientType: "privy" };
  expect(soleLinkedWallet([a, own, b])).toBe(own);
});
