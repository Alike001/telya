import type { FeeQuoteProvider } from "./service.ts";
import {
  BASE_SEPOLIA_USDC,
  BASE_SEPOLIA_TOKEN_MESSENGER,
  CCTP_STELLAR_DOMAIN,
  baseEvmConfigFromEnvironment,
  createBaseRpc,
  encodeCctpDepositForBurnWithHook,
  encodeErc20Transfer,
  estimateBaseTransactionFee,
  normalizeBaseUsdcAmount,
  readBaseUsdcAllowance,
} from "../../src/base/evm.ts";
import { FAST_FEE_HEADROOM, FAST_FEE_LABEL, fastFeeFor } from "../../src/domain/circle-fast.ts";
import { getCircleCctpStandardFeeQuote } from "../../src/base/circle.ts";
import {
  stellarCctpConfigFromEnvironment,
  stellarContractToBytes32,
} from "../../src/stellar/cctp.ts";

function atomicUsdcToDecimal(value: string): string {
  if (!/^\d+$/.test(value)) throw new Error("Atomic USDC amount is invalid");
  const padded = value.padStart(7, "0");
  const whole = padded.slice(0, -6).replace(/^0+(?=\d)/, "");
  const fraction = padded.slice(-6).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

export class BaseApprovalRequiredError extends Error {
  constructor(readonly amount: string) {
    super(`Approve exactly ${amount} USDC for Circle on Base Sepolia in Base wallet setup, then request a fresh payment review.`);
    this.name = "BaseApprovalRequiredError";
  }
}

/** Direct Stellar USDC is fully transferred; the configured sponsor pays XLM network costs. */
export const quoteSupportedPaymentFees: FeeQuoteProvider = async (input) => {
  if (input.route.id === "stellar_to_stellar") {
    if (!process.env.STELLAR_FEE_SPONSOR_SECRET?.trim()) return null;
    // No USDC fee is charged to the sender or deducted from the recipient amount.
    // The sponsor's actual XLM cost is determined by the signed transaction simulation.
    return [];
  }
  if (input.route.id === "base_to_base") {
    const rpc = createBaseRpc(baseEvmConfigFromEnvironment());
    const quote = await estimateBaseTransactionFee({
      rpc,
      from: input.sourceWallet.address,
      to: BASE_SEPOLIA_USDC,
      data: encodeErc20Transfer(input.destinationAddress, input.amount),
    });
    return [{
      kind: "network",
      payer: "sender",
      asset: "ETH",
      amount: quote.feeEth,
      label: "Estimated Base Sepolia gas",
    }];
  }
  if (input.route.id === "base_to_stellar_cctp") {
    if (!process.env.STELLAR_FEE_SPONSOR_SECRET?.trim()) return null;
    const circle = await getCircleCctpStandardFeeQuote({
      sourceDomain: input.route.sourceNetwork === "base" ? 6 : 27,
      destinationDomain: input.route.destinationNetwork === "stellar" ? 27 : 6,
    });
    // A nonzero rate needs gross/net fee arithmetic tied to Circle's on-chain
    // rounding. Keep the route unavailable until that exact behavior is proven.
    if (circle.minimumFeeBps !== "0") return null;
    const stellar = stellarCctpConfigFromEnvironment();
    const rpc = createBaseRpc(baseEvmConfigFromEnvironment());
    const deliver = normalizeBaseUsdcAmount(input.amount);
    let fastFee = 0n;
    if (input.speed === "fast") {
      const fast = await getCircleCctpStandardFeeQuote({ sourceDomain: 6, destinationDomain: 27, fast: true });
      const exact = fastFeeFor(deliver, fast.minimumFeeBps);
      if (exact === null) return null;
      fastFee = exact;
    }
    const burnAmount = deliver + fastFee;
    const burnText = atomicUsdcToDecimal(burnAmount.toString());
    const allowance = await readBaseUsdcAllowance({ rpc, owner: input.sourceWallet.address });
    if (allowance < burnAmount) {
      // An unapproved burn reverts in eth_estimateGas. The user must approve
      // this exact amount separately before an honest full route quote exists.
      let cover = burnAmount;
      if (fastFee === 0n) {
        // One permission covers either speed, so changing your mind never asks the wallet twice.
        try {
          const fast = await getCircleCctpStandardFeeQuote({ sourceDomain: 6, destinationDomain: 27, fast: true });
          cover += fastFeeFor(deliver, fast.minimumFeeBps) ?? 0n;
        } catch { /* the free speed does not depend on the fast price */ }
      }
      throw new BaseApprovalRequiredError(atomicUsdcToDecimal(cover.toString()));
    }
    const burn = await estimateBaseTransactionFee({
      rpc,
      from: input.sourceWallet.address,
      to: BASE_SEPOLIA_TOKEN_MESSENGER,
      data: encodeCctpDepositForBurnWithHook({
        amount: burnText,
        maxFee: fastFee > 0n ? atomicUsdcToDecimal((fastFee + FAST_FEE_HEADROOM).toString()) : "0",
        destinationDomain: CCTP_STELLAR_DOMAIN,
        mintRecipient: stellarContractToBytes32(stellar.forwarder),
        destinationCaller: stellarContractToBytes32(stellar.forwarder),
        forwardRecipient: input.destinationAddress,
      }),
    });
    return [
      {
        kind: "provider",
        payer: "sender",
        asset: "USDC",
        amount: fastFee > 0n ? atomicUsdcToDecimal(fastFee.toString()) : "0",
        label: fastFee > 0n ? FAST_FEE_LABEL : "Circle CCTP Standard fee",
      },
      {
        kind: "network",
        payer: "sender",
        asset: "ETH",
        amount: burn.feeEth,
        label: "Estimated Base CCTP burn gas",
      },
    ];
  }
  if (input.route.id === "stellar_to_base_cctp") {
    if (!process.env.STELLAR_FEE_SPONSOR_SECRET?.trim()) return null;
    const circle = await getCircleCctpStandardFeeQuote({
      sourceDomain: 27,
      destinationDomain: 6,
      forward: true,
    });
    // Standard must remain fee-free; the separate forwarding quote covers
    // destination Base gas and Circle's forwarding service charge.
    if (circle.minimumFeeBps !== "0" || circle.forwardFeeAtomic === undefined) {
      return null;
    }
    return [{
      kind: "provider",
      payer: "sender",
      asset: "USDC",
      amount: atomicUsdcToDecimal(circle.forwardFeeAtomic),
      label: "Circle destination forwarding fee",
    }];
  }
  return null;
};
