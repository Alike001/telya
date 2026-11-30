"use client";

import { useEffect, useRef, useState } from "react";
import { usePrivy, useWallets } from "@privy-io/react-auth";
import { ArrowDownLeft, CheckCircle2, Clock, KeyRound, Send } from "lucide-react";

import { authenticatedFetch } from "../authenticated-fetch";
import {
  captureSessionAccessToken,
  createSessionRequestGuard,
  type SessionRequestGuard,
} from "../session-request-guard";
import {
  createBrowserSmartAccountKit,
  restoreSmartAccount,
  type ConnectedSmartAccount,
  type SmartAccountPublicConfig,
} from "../../stellar/smart-account";
import { submitStellarUsdcTransfer } from "../../stellar/usdc";
import { submitStellarCctpBurn } from "../../stellar/cctp";
import {
  submitBaseCctpBurn,
  submitBaseUsdcTransfer,
  type Eip1193Provider,
} from "../../base/evm";
import {
  apiMessage,
  mergeVerifiedBalanceSnapshots,
  parsePaymentReview,
  parseResumableBaseCctpReview,
  parsePersistedPaymentHashes,
  parseVerifiedBalances,
} from "./conversation-payment";
import type {
  PaymentExecutionResult,
  PaymentReview,
  VerifiedBalance,
} from "./conversation-payment";
import {
  executeConversationPayment,
  reconcileConversationBaseDirectPayment,
  reconcileConversationBaseToStellarPayment,
  reconcileConversationCctpPayment,
  reconcileConversationPayment,
  type AuthenticatedRequest,
} from "./conversation-payment-execution";
import { resolveConversationIntent } from "./conversation-intent";
import { verifyRestoredAccountOwnership } from "../restored-account-ownership";
import { PaymentReviewCard } from "./payment-review-card";
import { prefillPayment } from "./prefill-payment";
import { clarificationNeed, continueDraft, type ConversationDraft } from "../../domain/conversation-draft";
import { VoiceComposer } from "./voice-composer";
import {
  resetConversationSession,
  type ChatMessage,
} from "./conversation-session";

type HomeProps = { readonly username?: string | null; readonly onReceive?: () => void };

export function greeting(hour: number): string {
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function ConversationalHome(props: HomeProps) {
  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) return <UnavailableConversation />;
  return <AuthenticatedConversation {...props} />;
}

function UnavailableConversation() {
  return (
    <div className="conversational-home-wrapper shell">
      <div className="conversation-stream" role="log" aria-label="Conversation stream">
        <div className="stream-item telya">
          <div className="stream-bubble"><p className="bubble-text">Unavailable: sign-in is not configured, so balances and payment review cannot be verified. No payment can be submitted.</p></div>
        </div>
      </div>
    </div>
  );
}

function AuthenticatedConversation({ username = null, onReceive }: HomeProps) {
  const { ready: authReady, authenticated, login, getAccessToken } = usePrivy();
  const { wallets } = useWallets();
  const [smartAccount, setSmartAccount] = useState<ConnectedSmartAccount | null>(null);
  const [balances, setBalances] = useState<readonly VerifiedBalance[]>([]);
  const [messages, setMessages] = useState<readonly ChatMessage[]>(
    () => resetConversationSession().messages,
  );
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const streamRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<ConversationDraft | null>(null);
  const configRef = useRef<SmartAccountPublicConfig | null>(null);
  const sessionGuardRef = useRef<SessionRequestGuard | null>(null);
  const resumedPaymentRef = useRef<string | null>(null);

  useEffect(() => {
    // Scroll the conversation itself. scrollIntoView would also move the page.
    const stream = streamRef.current;
    if (!stream) return;
    // A review opens at its amount and recipient, never already at the approve button.
    const latest = stream.lastElementChild as HTMLElement | null;
    const top = messages.at(-1)?.review && latest
      ? stream.scrollTop + latest.getBoundingClientRect().top - stream.getBoundingClientRect().top - 12
      : stream.scrollHeight;
    stream.scrollTo({ top, behavior: "smooth" });
  }, [messages, isProcessing]);

  useEffect(() => {
    sessionGuardRef.current?.cancel();
    sessionGuardRef.current = null;
    if (!authReady || !authenticated) {
      resumedPaymentRef.current = null;
      draftRef.current = null;
      const reset = resetConversationSession();
      setSmartAccount(null);
      setBalances([]);
      setMessages(reset.messages);
      setConversationId(reset.conversationId);
      setIsProcessing(false);
      configRef.current = null;
      return;
    }
    setSmartAccount(null);
    setBalances([]);
    configRef.current = null;
    const guard = createSessionRequestGuard();
    sessionGuardRef.current = guard;
    async function restore() {
      let request: AuthenticatedRequest;
      try {
        request = await captureOperationRequest(guard);
      } catch {
        if (guard.isActive()) {
          setSmartAccount(null);
          setBalances([]);
        }
        return;
      }
      try {
        const configResponse = await fetch("/api/stellar/config", { cache: "no-store" });
        if (configResponse.ok) {
          const config = await configResponse.json() as SmartAccountPublicConfig;
          if (!guard.isActive()) return;
          configRef.current = config;
          const account = await restoreSmartAccount(createBrowserSmartAccountKit(config));
          if (account) {
            const owned = await verifyRestoredAccountOwnership(
              account,
              request,
            );
            if (guard.isActive()) setSmartAccount(owned ? account : null);
          } else if (guard.isActive()) {
            setSmartAccount(null);
          }
        }
      } catch {
        if (guard.isActive()) setSmartAccount(null);
      }
      if (!guard.isActive()) return;
      await loadBalances(guard, request);
      if (!guard.isActive()) return;
      const resumeId = new URLSearchParams(window.location.search).get("resumePayment");
      if (resumeId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(resumeId) &&
          resumedPaymentRef.current !== resumeId) {
        resumedPaymentRef.current = resumeId;
        try {
          const response = await request(`/api/payments?id=${encodeURIComponent(resumeId)}`, { cache: "no-store" });
          const payload: unknown = await response.json();
          if (!guard.isActive()) return;
          const review = response.ok
            ? parseResumableBaseCctpReview(payload, resumeId)
            : null;
          if (review) {
            appendTelya(review.explanation, review, review.recipientAddress, guard);
          } else {
            appendTelya("This existing payment cannot be authorized again from its current recorded state. Check Activity before taking another action.", undefined, undefined, guard);
          }
        } catch {
          appendTelya("The existing payment could not be restored right now. Check Activity before taking another action.", undefined, undefined, guard);
        }
      }
    }
    void restore();
    return () => {
      guard.cancel();
      if (sessionGuardRef.current === guard) sessionGuardRef.current = null;
    };
  }, [authReady, authenticated, getAccessToken]);

  async function loadBalances(guard: SessionRequestGuard, request: AuthenticatedRequest) {
    let verified: readonly VerifiedBalance[] = [];
    try {
      const response = await request("/api/balances", { cache: "no-store" });
      if (response.ok) verified = parseVerifiedBalances(await response.json());
    } catch {
      verified = [];
    }
    try {
      const response = await request("/api/base/balances", { cache: "no-store" });
      if (response.ok) {
        verified = mergeVerifiedBalanceSnapshots(verified, parseVerifiedBalances(await response.json()));
      }
    } catch {
      // Keep the independently verified Stellar snapshot and the explicit
      // unavailable Base entries returned by /api/balances.
    }
    if (guard.isActive()) setBalances(verified);
  }

  /** A completed payment changes the balance the user is looking at. */
  async function refreshBalancesAfter(result: PaymentExecutionResult): Promise<PaymentExecutionResult> {
    const guard = sessionGuardRef.current;
    if (result.status === "completed" && guard?.isActive()) {
      try {
        await loadBalances(guard, await captureOperationRequest(guard));
      } catch {
        // The payment result is already verified; stale balances are not an error.
      }
    }
    return result;
  }

  async function captureOperationRequest(
    guard: SessionRequestGuard,
  ): Promise<AuthenticatedRequest> {
    const tokenProvider = await captureSessionAccessToken(getAccessToken, guard);
    return (input, init) => authenticatedFetch(input, init, tokenProvider);
  }

  function appendTelya(
    text: string,
    review?: PaymentReview,
    recipientLabel?: string,
    guard?: SessionRequestGuard,
    extra: Pick<ChatMessage, "choices" | "link"> = {},
  ) {
    if (guard && !guard.isActive()) return;
    setMessages((previous) => [...previous, {
      id: crypto.randomUUID(), sender: "telya", text, timestamp: "Just now",
      ...(review ? { review } : {}),
      ...(recipientLabel ? { recipientLabel } : {}),
      ...extra,
    }]);
  }

  async function persistUserMessage(
    text: string,
    guard: SessionRequestGuard,
    request: AuthenticatedRequest,
  ): Promise<{ conversationId: string; messageId: string } | null> {
    const response = await request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, ...(conversationId ? { conversationId } : {}) }),
    });
    const payload = await response.json() as {
      conversation?: { id?: unknown };
      message?: { id?: unknown };
    };
    if (!guard.isActive()) return null;
    const nextConversationId = conversationId ?? payload.conversation?.id;
    if (!response.ok || typeof nextConversationId !== "string" || typeof payload.message?.id !== "string") {
      throw new Error("The authenticated conversation could not be saved.");
    }
    if (!conversationId) setConversationId(nextConversationId);
    return { conversationId: nextConversationId, messageId: payload.message.id };
  }

  async function reconcilePayment(
    review: PaymentReview,
    submittedTransactionHash?: string,
  ): Promise<PaymentExecutionResult> {
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) throw new Error("Authenticated session changed.");
    const request = await captureOperationRequest(guard);
    let transactionHash = submittedTransactionHash;
    if (!transactionHash && review.sourceNetwork === "base") {
      const response = await request(
        `/api/payments?id=${encodeURIComponent(review.id)}`,
        { cache: "no-store" },
      );
      const hashes = response.ok
        ? parsePersistedPaymentHashes(await response.json(), review.id)
        : null;
      transactionHash = review.routeId === "base_to_base"
        ? hashes?.destinationTransactionHash
        : hashes?.sourceTransactionHash;
      if (!transactionHash) {
        throw new Error("No persisted Base transaction hash is available. Check the connected wallet before creating another payment.");
      }
    }
    if (review.routeId === "base_to_base" && transactionHash) {
      return reconcileConversationBaseDirectPayment(
        review,
        transactionHash,
        request,
      );
    }
    if (review.routeId === "base_to_stellar" && transactionHash) {
      return reconcileConversationBaseToStellarPayment(
        review,
        transactionHash,
        request,
      );
    }
    if (review.routeId === "stellar_to_base") {
      return reconcileConversationCctpPayment(
        review,
        transactionHash,
        request,
      );
    }
    return reconcileConversationPayment(
      review,
      transactionHash,
      request,
    );
  }

  async function confirmPayment(review: PaymentReview): Promise<PaymentExecutionResult> {
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) throw new Error("Authenticated session changed.");
    const request = await captureOperationRequest(guard);
    const config = configRef.current;
    if (review.sourceNetwork === "stellar" && (!smartAccount || !config)) {
      throw new Error("Connect and verify the same Stellar passkey account before authorizing.");
    }
    const getBaseProvider = async (sender: string): Promise<Eip1193Provider> => {
      const wallet = wallets.find((candidate) => candidate.address.toLowerCase() === sender.toLowerCase());
      if (!wallet) throw new Error("The server-authorized Base wallet is not connected to this Privy session.");
      await wallet.loginOrLink();
      await wallet.switchChain(84_532);
      const provider = await wallet.getEthereumProvider();
      const accounts = await provider.request({ method: "eth_accounts" });
      if (!Array.isArray(accounts) || !accounts.some((address) =>
        typeof address === "string" && address.toLowerCase() === sender.toLowerCase())) {
        throw new Error("The active Base wallet does not match the server-authorized source address.");
      }
      return {
        request: ({ method, params }) => provider.request({
          method,
          ...(params ? { params: [...params] } : {}),
        }),
      };
    };
    return executeConversationPayment(review, {
      config,
      smartAccount,
      request,
      createKit: createBrowserSmartAccountKit,
      restoreAccount: restoreSmartAccount,
      submitTransfer: submitStellarUsdcTransfer,
      submitCctpBurn: submitStellarCctpBurn,
      getBaseProvider,
      submitBaseTransfer: submitBaseUsdcTransfer,
      submitBaseCctpBurn,
    });
  }

  async function handleSendMessage(said: string, inputMode: "text" | "voice") {
    // An answer to Telya's last question completes that request; the complete
    // wording is what is saved, shown and validated.
    const draft = draftRef.current;
    draftRef.current = null;
    const text = (draft && continueDraft(draft, said)) ?? said;
    setMessages((previous) => [...previous.map(({ choices: _answered, ...message }) => message), {
      id: crypto.randomUUID(), sender: "user", text, timestamp: "Just now",
    }]);
    if (!authReady || !authenticated) {
      appendTelya("Sign in before Telya can save this request or verify any financial state. No payment has been submitted.");
      if (authReady) login();
      return;
    }
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) return;
    setIsProcessing(true);
    try {
      const request = await captureOperationRequest(guard);
      const saved = await persistUserMessage(text, guard, request);
      if (!saved || !guard.isActive()) return;
      const parsed = await resolveConversationIntent(
        text,
        inputMode,
        request,
      );
      if (!guard.isActive()) return;
      if (parsed.kind === "balance_check") {
        const stellar = balances.find((balance) => balance.network === "stellar" && balance.status === "verified");
        const base = balances.find((balance) => balance.network === "base" && balance.status === "verified");
        const stellarMessage = stellar?.amount != null
          ? `Your server-verified Stellar Testnet balance is ${stellar.amount} USDC.`
          : "Your Stellar USDC balance is unavailable; no zero balance is being assumed.";
        const baseMessage = base?.amount != null
          ? `Your server-verified Base Sepolia balance is ${base.amount} USDC.`
          : "Your Base USDC balance is unavailable; no zero balance is being assumed.";
        appendTelya(`${stellarMessage} ${baseMessage}`, undefined, undefined, guard);
        return;
      }
      if (parsed.kind === "activity_check") {
        appendTelya("Activity shows every payment and the stage it has reached.", undefined, undefined, guard, { link: { label: "Open Activity", href: "#activity" } });
        return;
      }
      if (parsed.kind === "contacts_check") {
        appendTelya("Your contacts are in their own tab. Choosing one only fills in a request for you to review.", undefined, undefined, guard, { link: { label: "Open Contacts", href: "#contacts" } });
        return;
      }
      if (parsed.kind === "ramp_check") {
        appendTelya("MoneyGram isn’t available yet. Telya is waiting for partner access. No cash transaction has been created.", undefined, undefined, guard);
        return;
      }
      if (parsed.kind === "judge_check") {
        appendTelya("Open the Testnet guide at the bottom of the page to see what can be tested today.", undefined, undefined, guard);
        return;
      }
      if (parsed.kind === "agent_pass_check") {
        appendTelya("You can create, use and revoke a pass in Agent Pass. Creating or revoking one needs your passkey.", undefined, undefined, guard, { link: { label: "Open Agent Pass", href: "#agent-pass" } });
        return;
      }
      if (parsed.kind === "clarification") {
        if (!parsed.blocked) {
          if (parsed.amount && !parsed.recipientInput) draftRef.current = { text, need: "recipient" };
          if (parsed.recipientInput && !parsed.amount) draftRef.current = { text, need: "amount" };
        }
        appendTelya(parsed.clarificationQuestion ?? "Please clarify the payment details.", undefined, undefined, guard);
        return;
      }
      if (parsed.kind !== "payment" || !parsed.amount || !parsed.recipientInput) {
        appendTelya("Enter an amount and recipient, such as ‘Send 5 USDC to @alice’.", undefined, undefined, guard);
        return;
      }

      const selectedWallet = parsed.requestedSourceNetwork
        ? balances.find((balance) => balance.network === parsed.requestedSourceNetwork && balance.status === "verified")
        : undefined;
      const response = await request("/api/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `conversation:${saved.messageId}`,
        },
        body: JSON.stringify({
          conversationId: saved.conversationId,
          intentMessageId: saved.messageId,
          inputMode,
          selectedSourceWalletId: selectedWallet?.walletId ?? null,
          intent: {
            amount: parsed.amount,
            asset: "USDC",
            recipientInput: parsed.recipientInput,
            requestedSourceNetwork: parsed.requestedSourceNetwork ?? null,
            requestedDestinationNetwork: parsed.requestedDestinationNetwork ?? null,
          },
        }),
      });
      const payload: unknown = await response.json();
      if (!guard.isActive()) return;
      const review = response.ok ? parsePaymentReview(payload) : null;
      if (review) {
        appendTelya(review.explanation, review, parsed.recipientInput, guard);
        return;
      }
      const details = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
      const need = details.status === "needs_clarification" && typeof details.question === "string"
        ? clarificationNeed(details.question)
        : null;
      if (need) draftRef.current = { text, need };
      appendTelya(apiMessage(
        payload,
        response.status === 503
          ? "Payment review is temporarily unavailable because a required provider could not be verified. No payment has been submitted."
          : "Telya could not create a verified payment review. No payment has been submitted.",
      ), undefined, undefined, guard, {
        ...(need === "source" || need === "destination" ? { choices: ["Stellar", "Base"] } : {}),
        ...(details.error === "base_approval_required"
          ? { link: { label: "Approve in your account", href: "/onboarding" } }
          : {}),
      });
    } catch (error) {
      appendTelya(error instanceof Error
        ? `${error.message} No payment has been submitted.`
        : "The request could not be verified. No payment has been submitted.", undefined, undefined, guard);
    } finally {
      if (guard.isActive()) setIsProcessing(false);
    }
  }

  const stellarBalance = balances.find((balance) => balance.network === "stellar" && balance.status === "verified");
  const baseBalance = balances.find((balance) => balance.network === "base" && balance.status === "verified");
  const started = messages.length > 1;
  return (
    <div className={`home ${started ? "started" : ""}`}>
      <div className="home-balances" aria-label="Balances">
        <div><span>Stellar</span><strong className="tabular">{stellarBalance?.amount ? `${stellarBalance.amount} USDC` : "Unavailable"}</strong></div>
        <div><span>Base</span><strong className="tabular">{baseBalance?.amount ? `${baseBalance.amount} USDC` : "Unavailable"}</strong></div>
        {smartAccount
          ? <span className="connected"><CheckCircle2 aria-hidden="true" /> Passkey connected</span>
          : authenticated
            ? <a href="/onboarding" className="button quiet">Connect passkey</a>
            : <button type="button" className="button quiet" onClick={login}>Sign in</button>}
      </div>
      <div className="conversation-stream" role="log" aria-label="Conversation" ref={streamRef}>
        {!started && (
          <div className="home-welcome">
            <h1>{greeting(new Date().getHours())}{username ? `, @${username}` : ""}</h1>
            <p>Who would you like to pay?</p>
            <div className="home-actions">
              <button type="button" onClick={() => prefillPayment("Send 1 USDC to @")}>
                <Send aria-hidden="true" /><strong>Send to someone</strong><span>By username or address</span>
              </button>
              <button type="button" onClick={onReceive}>
                <ArrowDownLeft aria-hidden="true" /><strong>Receive</strong><span>Your address and test USDC</span>
              </button>
              <a href="#agent-pass">
                <KeyRound aria-hidden="true" /><strong>Give an agent an allowance</strong><span>Limited, and yours to revoke</span>
              </a>
              <a href="#activity">
                <Clock aria-hidden="true" /><strong>Where is my money?</strong><span>Every payment, stage by stage</span>
              </a>
            </div>
          </div>
        )}
        {(started ? messages : []).map((message) => (
          <div key={message.id} className={`stream-item ${message.sender}`}>
            <div className="stream-bubble"><p className="bubble-text">{message.text}</p></div>
            {message.review && message.recipientLabel && (
              <PaymentReviewCard
                review={message.review}
                recipientLabel={message.recipientLabel}
                canAuthorize={Boolean(authenticated && (
                  message.review.sourceNetwork === "base" ? wallets.length > 0 : smartAccount
                ))}
                onConfirm={async () => refreshBalancesAfter(await confirmPayment(message.review!))}
                onRefresh={async (transactionHash) => refreshBalancesAfter(await reconcilePayment(message.review!, transactionHash))}
                onCancel={() => setMessages((previous) => previous.filter((item) => item.id !== message.id))}
              />
            )}
            {message.choices && (
              <div className="stream-choices">
                {message.choices.map((choice) => (
                  <button key={choice} type="button" className="button quiet" disabled={isProcessing}
                    onClick={() => { void handleSendMessage(choice, "text"); }}>{choice}</button>
                ))}
              </div>
            )}
            {message.link && <a className="text-link" href={message.link.href}>{message.link.label}</a>}
          </div>
        ))}
        {isProcessing && (
          <div className="stream-item telya" role="status">
            <div className="stream-bubble thinking"><span /><span /><span /><em>Checking</em></div>
          </div>
        )}
      </div>
      <div className="docked-composer-area">
        <VoiceComposer onSend={(text, mode) => { void handleSendMessage(text, mode); }} isProcessing={isProcessing} />
        <p className="composer-note">Nothing moves until you review it and approve.</p>
      </div>
    </div>
  );
}
