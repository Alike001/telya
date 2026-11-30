import { Buffer } from "node:buffer";
import { StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";

import {
  BASE_SEPOLIA_MESSAGE_TRANSMITTER,
  BASE_SEPOLIA_CHAIN_ID,
  BASE_SEPOLIA_USDC,
  approveBaseCctpAllowance,
  encodeCctpDepositForBurnWithHook,
  encodeCctpForwarderHookData,
  encodeCctpReceiveMessage,
  encodeErc20Transfer,
  estimateBaseTransactionFee,
  formatBaseWeiAsEth,
  findBaseCctpMessage,
  normalizeBaseUsdcAmount,
  readBaseUsdcAllowance,
  readBaseUsdcBalance,
  submitBaseCctpBurn,
  parseCctpMessage,
  verifyBaseCctpMint,
  verifyBaseUsdcTransfer,
  METAMASK_DELEGATION_MANAGER,
  REDEEMED_DELEGATION_TOPIC,
  type BaseTransactionReceipt,
  type BaseRpc,
} from "./evm";

const TX_HASH = `0x${"a".repeat(64)}`;
const RECIPIENT = `0x${"b".repeat(40)}`;
const SENDER = `0x${"1".repeat(40)}`;
const STELLAR_RECIPIENT = StrKey.encodeContract(Buffer.alloc(32, 0x55));
const TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const MESSAGE_TOPIC =
  "0x8c5261668696ce22758910d05bab8f186d6eb247ceac2af2e82c7dc17669b036";

function word(value: bigint): string {
  return value.toString(16).padStart(64, "0");
}

function finalizedRpc(receipt: BaseTransactionReceipt): BaseRpc {
  const request = vi.fn(async (method: string) => {
    if (method === "eth_getTransactionReceipt") return receipt;
    if (method === "eth_getTransactionByHash") {
      return { hash: TX_HASH, from: SENDER, to: BASE_SEPOLIA_USDC, input: "0xa9059cbb" };
    }
    if (method === "eth_getBlockByNumber") return { number: "0x200" };
    throw new Error(`Unexpected RPC method: ${method}`);
  });
  return { request: request as unknown as BaseRpc["request"] };
}

describe("Base Sepolia transaction encoding and verification", () => {
  it("reads an exact on-chain Base Sepolia USDC balance and rejects wrong-chain or malformed RPC data", async () => {
    const rpc = {
      request: vi.fn(async (method: string) => method === "eth_chainId" ? `0x0${BASE_SEPOLIA_CHAIN_ID.toString(16)}` : `0x${word(12_345_678n)}`),
    } as unknown as BaseRpc;
    await expect(readBaseUsdcBalance({ rpc, owner: SENDER })).resolves.toBe("12.345678");
    expect(rpc.request).toHaveBeenCalledWith("eth_call", [{
      to: BASE_SEPOLIA_USDC.toLowerCase(),
      data: `0x70a08231${SENDER.slice(2).padStart(64, "0")}`,
    }, "latest"]);

    const zeroRpc = {
      request: vi.fn(async (method: string) => method === "eth_chainId" ? `0x${BASE_SEPOLIA_CHAIN_ID.toString(16)}` : `0x${word(0n)}`),
    } as unknown as BaseRpc;
    await expect(readBaseUsdcBalance({ rpc: zeroRpc, owner: SENDER })).resolves.toBe("0");
    const wrongChain = {
      request: vi.fn(async () => "0x1"),
    } as unknown as BaseRpc;
    await expect(readBaseUsdcBalance({ rpc: wrongChain, owner: SENDER })).rejects.toMatchObject({ code: "WRONG_NETWORK" });
    expect(wrongChain.request).toHaveBeenCalledTimes(1);
    const malformed = {
      request: vi.fn(async (method: string) => method === "eth_chainId" ? `0x${BASE_SEPOLIA_CHAIN_ID.toString(16)}` : "0x1"),
    } as unknown as BaseRpc;
    await expect(readBaseUsdcBalance({ rpc: malformed, owner: SENDER })).rejects.toMatchObject({ code: "RPC_FAILED" });
  });

  it("quotes exact deterministic calldata using Base Sepolia gas quantities", async () => {
    const rpc = { request: vi.fn()
      .mockResolvedValueOnce("0x14a34")
      .mockResolvedValueOnce("0x5208")
      .mockResolvedValueOnce("0x3b9aca00") } as BaseRpc;
    const data = encodeErc20Transfer(RECIPIENT, "5");
    await expect(estimateBaseTransactionFee({
      rpc,
      from: SENDER,
      to: BASE_SEPOLIA_USDC,
      data,
    })).resolves.toEqual({
      gasLimit: 21_000n,
      gasPriceWei: 1_000_000_000n,
      feeWei: 21_000_000_000_000n,
      feeEth: "0.000021",
    });
    expect(rpc.request).toHaveBeenNthCalledWith(2, "eth_estimateGas", [{
      from: SENDER.toLowerCase(),
      to: BASE_SEPOLIA_USDC.toLowerCase(),
      data: data.toLowerCase(),
    }, "latest"]);
  });

  it("reads the exact TokenMessenger allowance used by CCTP approval planning", async () => {
    const rpc = { request: vi.fn()
      .mockResolvedValueOnce("0x14a34")
      .mockResolvedValueOnce(`0x${word(5_000_000n)}`) } as BaseRpc;
    await expect(readBaseUsdcAllowance({ rpc, owner: SENDER })).resolves.toBe(5_000_000n);
    expect(rpc.request).toHaveBeenNthCalledWith(2, "eth_call", [{
      from: SENDER.toLowerCase(),
      to: BASE_SEPOLIA_USDC.toLowerCase(),
      data: expect.stringMatching(/^0xdd62ed3e/),
    }, "latest"]);
  });

  it("requires separately reviewed allowance before a CCTP burn and never submits on zero allowance", async () => {
    const provider = { request: vi.fn(async ({ method }: { method: string }) => {
      if (method === "eth_chainId") return "0x14a34";
      if (method === "eth_call") return `0x${word(0n)}`;
      throw new Error(`Unexpected wallet method: ${method}`);
    }) };
    await expect(submitBaseCctpBurn({
      provider, sender: SENDER, burnAmount: "0.1", maxFee: "0",
      destinationDomain: 27, mintRecipient: `0x${"2".repeat(64)}`,
      destinationCaller: `0x${"2".repeat(64)}`, forwardRecipient: STELLAR_RECIPIENT,
    })).rejects.toThrow("allowance changed");
    expect(provider.request.mock.calls.some(([input]) => input.method === "eth_sendTransaction")).toBe(false);
  });

  it("approves only the exact amount and confirms the on-chain allowance before reporting success", async () => {
    let allowance = 0n;
    const onSubmitted = vi.fn();
    const provider = { request: vi.fn(async ({ method, params }: { method: string; params?: readonly unknown[] }) => {
      if (method === "eth_chainId") return "0x14a34";
      if (method === "eth_call") return `0x${word(allowance)}`;
      if (method === "eth_sendTransaction") {
        expect(params?.[0]).toEqual(expect.objectContaining({
          from: SENDER.toLowerCase(), to: BASE_SEPOLIA_USDC.toLowerCase(),
          data: expect.stringMatching(/^0x095ea7b3/),
        }));
        return TX_HASH;
      }
      if (method === "eth_getTransactionReceipt") {
        allowance = 100_000n;
        return { transactionHash: TX_HASH, blockNumber: "0x10", status: "0x1" };
      }
      throw new Error(`Unexpected wallet method: ${method}`);
    }) };
    await expect(approveBaseCctpAllowance({
      provider, sender: SENDER, amount: "0.1", onSubmitted,
    })).resolves.toEqual({ status: "approved", transactionHash: TX_HASH });
    expect(onSubmitted).toHaveBeenCalledWith(TX_HASH);
    expect(provider.request.mock.calls.filter(([input]) => input.method === "eth_sendTransaction")).toHaveLength(1);
    await expect(approveBaseCctpAllowance({ provider, sender: SENDER, amount: "0.1" }))
      .resolves.toEqual({ status: "already_approved" });
    expect(provider.request.mock.calls.filter(([input]) => input.method === "eth_sendTransaction")).toHaveLength(1);
  });

  it("does not report approval success from a receipt when the exact allowance is still absent", async () => {
    const provider = { request: vi.fn(async ({ method }: { method: string }) => {
      if (method === "eth_chainId") return "0x14a34";
      if (method === "eth_call") return `0x${word(0n)}`;
      if (method === "eth_sendTransaction") return TX_HASH;
      if (method === "eth_getTransactionReceipt") {
        return { transactionHash: TX_HASH, blockNumber: "0x10", status: "0x1" };
      }
      throw new Error(`Unexpected wallet method: ${method}`);
    }) };
    await expect(approveBaseCctpAllowance({ provider, sender: SENDER, amount: "0.1" }))
      .rejects.toThrow("does not cover");
  });

  it("formats summed wei quotes exactly without floating point", () => {
    expect(formatBaseWeiAsEth(42_000_000_000_000n)).toBe("0.000042");
    expect(formatBaseWeiAsEth(1_000_000_000_000_000_001n)).toBe("1.000000000000000001");
    expect(() => formatBaseWeiAsEth(-1n)).toThrow();
  });

  it.each([
    { chainId: "0x1", estimate: "0x5208", gasPrice: "0x1" },
    { chainId: "0x14a34", estimate: "21000", gasPrice: "0x1" },
    { chainId: "0x14a34", estimate: "0x0", gasPrice: "0x1" },
    { chainId: "0x14a34", estimate: "0x5208", gasPrice: "0x0" },
  ])("fails closed for invalid or wrong-network gas evidence %#", async ({ chainId, estimate, gasPrice }) => {
    const rpc = { request: vi.fn()
      .mockResolvedValueOnce(chainId)
      .mockResolvedValueOnce(estimate)
      .mockResolvedValueOnce(gasPrice) } as BaseRpc;
    await expect(estimateBaseTransactionFee({
      rpc,
      from: SENDER,
      to: BASE_SEPOLIA_USDC,
      data: encodeErc20Transfer(RECIPIENT, "5"),
    })).rejects.toThrow();
  });

  it("converts decimal USDC to six decimal places without floating point", () => {
    expect(normalizeBaseUsdcAmount("2.000001")).toBe(2_000_001n);
    expect(normalizeBaseUsdcAmount("0.000001")).toBe(1n);
    expect(() => normalizeBaseUsdcAmount("0.0000001")).toThrow();
    expect(() => normalizeBaseUsdcAmount("1e3")).toThrow();
  });

  it("encodes ERC-20 and Circle V2 calls with exact integer amounts", () => {
    expect(encodeErc20Transfer(RECIPIENT, "1.25")).toBe(
      `0xa9059cbb${RECIPIENT.slice(2).padStart(64, "0")}${word(1_250_000n)}`,
    );
    const forwarder = `0x${"c".repeat(64)}`;
    const hook = encodeCctpForwarderHookData(STELLAR_RECIPIENT).slice(2);
    expect(encodeCctpDepositForBurnWithHook({
      amount: "1",
      destinationDomain: 27,
      mintRecipient: forwarder,
      destinationCaller: forwarder,
      forwardRecipient: STELLAR_RECIPIENT,
    })).toBe(`0x779b432d${word(1_000_000n)}${word(27n)}${"c".repeat(64)}${BASE_SEPOLIA_USDC.slice(2).toLowerCase().padStart(64, "0")}${"c".repeat(64)}${word(0n)}${word(2000n)}${word(256n)}${word(BigInt(hook.length / 2))}${hook.padEnd(Math.ceil(hook.length / 64) * 64, "0")}`);
    expect(() => encodeCctpDepositForBurnWithHook({
      amount: "1", destinationDomain: 27, mintRecipient: forwarder,
      destinationCaller: `0x${"0".repeat(64)}`, forwardRecipient: STELLAR_RECIPIENT,
    })).toThrow("same nonzero forwarder");
    expect(encodeCctpReceiveMessage("0x0102", "0xaabb")).toBe(
      `0x57ecfd28${word(64n)}${word(128n)}${word(2n)}0102${"0".repeat(60)}${word(2n)}aabb${"0".repeat(60)}`,
    );
  });

  it("only verifies one finalized USDC transfer to the expected recipient and amount", async () => {
    const receipt: BaseTransactionReceipt = {
      transactionHash: TX_HASH,
      status: "0x1",
      blockNumber: "0x100",
      logs: [{
        address: BASE_SEPOLIA_USDC,
        topics: [TOPIC, `0x${SENDER.slice(2).padStart(64, "0")}`, `0x${RECIPIENT.slice(2).padStart(64, "0")}`],
        data: `0x${word(5_000_000n)}`,
      }],
    };
    await expect(verifyBaseUsdcTransfer({
      rpc: finalizedRpc(receipt),
      txHash: TX_HASH,
      expectedRecipient: RECIPIENT,
      expectedSender: SENDER,
      expectedAmount: "5",
    })).resolves.toMatchObject({ status: "verified", recipient: RECIPIENT, amount: "5" });
    await expect(verifyBaseUsdcTransfer({
      rpc: finalizedRpc(receipt),
      txHash: TX_HASH,
      expectedRecipient: RECIPIENT,
      expectedSender: SENDER,
      expectedAmount: "4.999999",
    })).resolves.toMatchObject({ status: "mismatch" });
  });

  describe("a transfer MetaMask relayed for the wallet", () => {
    const RELAY = `0x${"9".repeat(40)}`;
    const pad = (value: string) => `0x${value.slice(2).padStart(64, "0")}`;
    const transfer = { address: BASE_SEPOLIA_USDC, topics: [TOPIC, pad(SENDER), pad(RECIPIENT)], data: `0x${word(5_000_000n)}` };
    const redeemed = (owner = SENDER, address = METAMASK_DELEGATION_MANAGER) =>
      ({ address, topics: [REDEEMED_DELEGATION_TOPIC, pad(owner), pad(RELAY)], data: "0x" });
    const check = (logs: BaseTransactionReceipt["logs"], finalized = "0x200", to: string = METAMASK_DELEGATION_MANAGER) => {
      const receipt = { transactionHash: TX_HASH, status: "0x1", blockNumber: "0x100", logs };
      const request = async (method: string) => method === "eth_getTransactionReceipt" ? receipt
        : method === "eth_getTransactionByHash" ? { hash: TX_HASH, from: RELAY, to, input: "0x" } : { number: finalized };
      return verifyBaseUsdcTransfer({ rpc: { request: request as unknown as BaseRpc["request"] }, txHash: TX_HASH,
        expectedRecipient: RECIPIENT, expectedSender: SENDER, expectedAmount: "5" });
    };
    it("is delivered once final, and only included before that", async () => {
      await expect(check([transfer, redeemed()])).resolves.toMatchObject({ status: "verified", amount: "5" });
      await expect(check([transfer, redeemed()], "0x50")).resolves.toEqual({ status: "pending", transactionHash: TX_HASH, included: true });
    });
    it("is refused without proof of this wallet's own authority", async () => {
      await expect(check([transfer])).resolves.toMatchObject({ status: "mismatch" });
      await expect(check([transfer, redeemed(RECIPIENT)])).resolves.toMatchObject({ status: "mismatch" });
      await expect(check([transfer, redeemed(SENDER, RELAY)])).resolves.toMatchObject({ status: "mismatch" });
      await expect(check([transfer, redeemed(), redeemed(RECIPIENT)])).resolves.toMatchObject({ status: "mismatch" });
      await expect(check([transfer, redeemed()], "0x200", RELAY)).resolves.toMatchObject({ status: "mismatch" });
      await expect(check([{ ...transfer, data: `0x${word(4_999_999n)}` }, redeemed()])).resolves.toMatchObject({ status: "mismatch" });
    });
    it("is never judged a failure before its block is final", async () => {
      await expect(check([transfer], "0x50")).resolves.toEqual({ status: "pending", transactionHash: TX_HASH });
    });
  });

  it("verifies a Circle mint from the zero address with a real nonzero transaction submitter", async () => {
    const message = "0x01020304";
    const attestation = `0x${"c".repeat(130)}`;
    const input = encodeCctpReceiveMessage(message, attestation);
    const receipt: BaseTransactionReceipt = {
      transactionHash: TX_HASH,
      status: "0x1",
      blockNumber: "0x100",
      logs: [{
        address: BASE_SEPOLIA_USDC,
        topics: [TOPIC, `0x${"0".repeat(64)}`, `0x${RECIPIENT.slice(2).padStart(64, "0")}`],
        data: `0x${word(5_000_000n)}`,
      }],
    };
    const rpc: BaseRpc = {
      request: vi.fn(async (method: string) => {
        if (method === "eth_getTransactionReceipt") return receipt;
        if (method === "eth_getBlockByNumber") return { number: "0x200" };
        if (method === "eth_getTransactionByHash") {
          return {
            hash: TX_HASH,
            from: SENDER,
            to: BASE_SEPOLIA_MESSAGE_TRANSMITTER,
            input,
          };
        }
        throw new Error(`Unexpected RPC method: ${method}`);
      }) as unknown as BaseRpc["request"],
    };

    await expect(verifyBaseCctpMint({
      rpc,
      txHash: TX_HASH,
      message,
      attestation,
      expectedRecipient: RECIPIENT,
      expectedAmount: "5",
    })).resolves.toMatchObject({ status: "verified", recipient: RECIPIENT, amount: "5" });
  });

  it("decodes the MessageSent bytes and CCTP V2 message domains", () => {
    const u32 = (value: number) => value.toString(16).padStart(8, "0");
    const header = [
      u32(1),
      u32(6),
      u32(27),
      `0x${"4".repeat(64)}`.slice(2),
      `0x${"1".repeat(64)}`.slice(2),
      `0x${"2".repeat(64)}`.slice(2),
      `0x${"0".repeat(64)}`.slice(2),
      u32(2_000),
      u32(2_000),
    ].join("");
    const body = [
      u32(1),
      BASE_SEPOLIA_USDC.slice(2).toLowerCase().padStart(64, "0"),
      RECIPIENT.slice(2).padStart(64, "0"),
      word(7_000_000n),
      `0x${"0".repeat(24)}${"3".repeat(40)}`.slice(2),
      word(100_000n),
      word(50_000n),
      word(123_456n),
      word(0n),
    ].join("");
    const message = `${header}${body}`;
    const messageData = `${word(32n)}${word(BigInt(message.length / 2))}${message}`;
    const extracted = findBaseCctpMessage({
      messageTransmitterAddress: BASE_SEPOLIA_MESSAGE_TRANSMITTER,
      receipt: {
        transactionHash: TX_HASH,
        status: "0x1",
        blockNumber: "0x10",
        logs: [{
          address: BASE_SEPOLIA_MESSAGE_TRANSMITTER,
          topics: [MESSAGE_TOPIC],
          data: `0x${messageData}`,
        }],
      },
    });
    expect(extracted).toBe(`0x${message}`);
    expect(parseCctpMessage(extracted!)).toMatchObject({
      sourceDomain: 6,
      destinationDomain: 27,
      nonce: `0x${"4".repeat(64)}`,
      amount: 7_000_000n,
      maxFee: 100_000n,
      feeExecuted: 50_000n,
      expirationBlock: 123_456n,
    });
  });
});
