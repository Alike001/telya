"use client";

import { useEffect, useRef, useState } from "react";
import { useConnectWallet, usePrivy, useWallets } from "@privy-io/react-auth";
import { ChevronDown, Eye, EyeOff, History, SquarePen, X } from "lucide-react";

import { authenticatedFetch } from "../authenticated-fetch";
import {
  captureSessionAccessToken,
  createSessionRequestGuard,
  type SessionRequestGuard,
} from "../session-request-guard";
import {
  connectSmartAccount,
  createBrowserSmartAccountKit,
  restoreSmartAccount,
  type ConnectedSmartAccount,
  type SmartAccountPublicConfig,
} from "../../stellar/smart-account";
import { submitStellarUsdcTransfer } from "../../stellar/usdc";
import { submitStellarCctpBurn } from "../../stellar/cctp";
import {
  approveBaseCctpAllowance,
  submitBaseCctpBurn,
  submitBaseUsdcTransfer,
  type Eip1193Provider,
} from "../../base/evm";
import {
  apiMessage,
  mergeVerifiedBalanceSnapshots,
  parsePaymentReview,
  parseWaitingReview,
  parsePersistedPaymentHashes,
  parseVerifiedBalances,
} from "./conversation-payment";
import type {
  PaymentExecutionResult,
  PaymentReview,
  VerifiedBalance,
} from "./conversation-payment";
import {
  alreadySubmittedHash,
  carryRefusal,
  ClearToRetryError,
  declinedInWallet,
  noteNothingLeft,
  executeConversationPayment,
  reconcileConversationBaseDirectPayment,
  reconcileConversationBaseToStellarPayment,
  reconcileConversationCctpPayment,
  reconcileConversationPayment,
  type AuthenticatedRequest,
} from "./conversation-payment-execution";
import { resolveConversationIntent } from "./conversation-intent";
import { verifyRestoredAccountOwnership } from "../restored-account-ownership";
import { HomeFeed, MoneyInOut, PayPeople, usePeople } from "./home-panels";
import { ReceivedStrip } from "./received-payments";
import { createLink, findLink } from "../../demo/claim-link";
import { AmountCard, LinkCard, MissingCard, OpenLinks, PendingClaim, PersonCard, RequestCard } from "./chat-cards";
import { DemoHome } from "./demo-home";
import { BaseLogo, NetworkLogo, StellarLogo } from "./token-logos";
import { PaymentPeek } from "./payment-peek";
import { PaymentReviewCard } from "./payment-review-card";
import { prefillPayment } from "./prefill-payment";
import { askedAbout, readSpoken } from "../../domain/spoken";
import { ownTransferText } from "../../domain/own-transfer";
import { clarificationNeed, continueDraft, type ConversationDraft } from "../../domain/conversation-draft";
import type { SmartAccountKit } from "smart-account-kit";
import { passkeyMessage } from "../account-summary";
import { goToSignIn, takeDraft, takeReview } from "../sign-in";
import { addAmounts, asksForWaitingPayment, displayAmount, isActionable } from "../../domain/pending-payment";
import { isBareApproval } from "../../domain/reply-guard";
import { parseLink, parseSavedChats, parseSavedMessages } from "../../domain/chat-history";
import { finishCard, readAsk, readWho } from "../../domain/pay-request";
import { readPaymentAmount } from "../../domain/payment-text";
import { ChatHistory } from "./chat-history";
import { usePreferences } from "./preferences";
import { VoiceComposer } from "./voice-composer";
import { VoiceOverlay, type VoiceAnswer } from "./voice-overlay";
import {
  conversationWelcome,
  resetConversationSession,
  type ChatMessage,
  type PaymentRequest,
} from "./conversation-session";

type HomeProps = {
  readonly username?: string | null;
  readonly stellarAddress?: string | null;
  readonly baseAddress?: string | null;
  readonly onReceive?: () => void;
  readonly onLinkBase?: () => void;
  readonly linkingBase?: boolean;
  readonly hasAccount?: boolean;
};
type MessageExtra = Pick<ChatMessage, "card" | "choices" | "link" | "allowance" | "connect" | "request">;
type Waiting = { readonly review: PaymentReview; readonly label: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type WaitingRow = Parameters<typeof isActionable>[0] & { readonly id: string };

function isPaymentText(text: string): boolean {
  return /\b(?:send|pay|transfer)\b/i.test(text) && (text.includes("@") || readPaymentAmount(text).status === "found");
}

const HIDDEN_KEY = "telya.hidden-waiting";
function waitingHidden(id: string): boolean {
  try { return (window.localStorage.getItem(HIDDEN_KEY) ?? "").split(",").includes(id); } catch { return false; }
}
/** Only quiets the reminder. Asking to see the payment still finds it. */
function hideWaiting(id: string): void {
  try { window.localStorage.setItem(HIDDEN_KEY, [...(window.localStorage.getItem(HIDDEN_KEY) ?? "").split(",").slice(-20), id].join(",")); } catch { /* shown again next time */ }
}

/** A bounded permission, given to Circle only, that saves a wallet popup on later payments. */
const EASY_LIMIT = 25;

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

function AuthenticatedConversation({ username = null, stellarAddress = null, baseAddress = null, onReceive, onLinkBase, linkingBase = false, hasAccount = true }: HomeProps) {
  const { ready: authReady, authenticated, getAccessToken } = usePrivy();
  const { wallets } = useWallets();
  const { connectWallet } = useConnectWallet();
  const [smartAccount, setSmartAccount] = useState<ConnectedSmartAccount | null>(null);
  const [balances, setBalances] = useState<readonly VerifiedBalance[]>([]);
  const [messages, setMessages] = useState<readonly ChatMessage[]>(
    () => resetConversationSession().messages,
  );
  const reviewRef = useRef<string | null>(null);
  const restoredRef = useRef(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [balancesLoading, setBalancesLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const names = usePeople();
  const [paidLinks, setPaidLinks] = useState<readonly string[]>([]);
  const [talking, setTalking] = useState(false);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [connecting, setConnecting] = useState(false);
  const kitRef = useRef<SmartAccountKit | null>(null);
  const [preferences, changePreferences] = usePreferences();
  const conversationRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  // The page is prerendered, so the local hour is only known in the browser.
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => { setHour(new Date().getHours()); }, []);
  useEffect(() => { window.dispatchEvent(new CustomEvent("telya:chat-changed", { detail: conversationId })); }, [conversationId]);
  const streamRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<ConversationDraft | null>(null);
  const configRef = useRef<SmartAccountPublicConfig | null>(null);
  const sessionGuardRef = useRef<SessionRequestGuard | null>(null);

  useEffect(() => {
    // Scroll the conversation itself. scrollIntoView would also move the page.
    const stream = streamRef.current;
    if (!stream) return;
    // A review opens at its amount and recipient, never already at the approve button.
    const latest = stream.lastElementChild as HTMLElement | null;
    const top = (messages.at(-1)?.review) && latest
      ? stream.scrollTop + latest.getBoundingClientRect().top - stream.getBoundingClientRect().top - 12
      : stream.scrollHeight;
    if (messages.length > 1) stream.scrollTo({ top, behavior: "smooth" });
  }, [messages, isProcessing]);

  useEffect(() => {
    sessionGuardRef.current?.cancel();
    sessionGuardRef.current = null;
    if (!authReady || !authenticated) {
      draftRef.current = null;
      kitRef.current = null;
      setWaiting(null);
      const reset = resetConversationSession();
      setSmartAccount(null);
      setBalances([]);
      setMessages(reset.messages);
      conversationRef.current = null;
      setConversationId(reset.conversationId);
      setIsProcessing(false);
      configRef.current = null;
      return;
    }
    setSmartAccount(null);
    setBalances([]);
    setBalancesLoading(true);
    configRef.current = null;
    const guard = createSessionRequestGuard();
    sessionGuardRef.current = guard;
    restoredRef.current = false;
    async function restore() {
      let request: AuthenticatedRequest;
      try {
        request = await captureOperationRequest(guard);
      } catch {
        if (guard.isActive()) {
          setSmartAccount(null);
          setBalances([]);
          setBalancesLoading(false);
          if (reviewRef.current) { prefillPayment(reviewRef.current); reviewRef.current = null; }
        }
        return;
      }
      // Balances do not depend on this device's passkey, so neither waits for the other.
      const balancesReady = loadBalances(guard, request);
      try {
        const configResponse = await fetch("/api/stellar/config", { cache: "no-store" });
        if (configResponse.ok) {
          const config = await configResponse.json() as SmartAccountPublicConfig;
          if (!guard.isActive()) return;
          configRef.current = config;
          kitRef.current = createBrowserSmartAccountKit(config);
          const account = await restoreSmartAccount(kitRef.current);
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
      await balancesReady;
      if (!guard.isActive()) return;
      // Every visit starts clean. Past chats stay in the list, and a waiting payment is offered.
      const requested = new URLSearchParams(window.location.search).get("resumePayment");
      const only = requested && UUID.test(requested) ? requested : null;
      const found = await loadWaiting(guard, request, only, true).catch(() => null);
      restoredRef.current = true;
      startReview();
      if (only && found) { setWaiting(null); appendTelya("Here it is. Nothing moves until you approve it.", found.review, found.label, guard); }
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
    if (guard.isActive()) {
      setBalances(verified);
      setBalancesLoading(false);
    }
  }

  async function loadWaiting(guard: SessionRequestGuard, request: AuthenticatedRequest, only: string | null = null, quiet = false): Promise<Waiting | null> {
    let id = only;
    if (!id) {
      const response = await request("/api/payments?limit=10", { cache: "no-store" });
      const list = response.ok ? (await response.json() as { payments?: unknown }).payments : null;
      const found = (Array.isArray(list) ? list as WaitingRow[] : []).find((payment) => isActionable(payment) && (!quiet || !waitingHidden(payment.id)));
      id = found?.id ?? null;
    }
    if (!id) {
      if (guard.isActive()) setWaiting(null);
      return null;
    }
    const response = await request(`/api/payments?id=${encodeURIComponent(id)}`, { cache: "no-store" });
    const review = response.ok ? parseWaitingReview(await response.json(), id) : null;
    const next = review ? { review, label: review.recipientAddress } : null;
    if (guard.isActive()) setWaiting(next);
    return next;
  }

  /** A past review becomes its real state. Only a payment still waiting shows an approve button. */
  async function fetchChat(id: string, request: AuthenticatedRequest): Promise<ChatMessage[] | null> {
    const response = await request(`/api/conversations?id=${encodeURIComponent(id)}&limit=200`, { cache: "no-store" });
    const saved = response.ok ? parseSavedMessages(await response.json()) : null;
    if (!saved) return null;
    return [conversationWelcome, ...saved.map((message): ChatMessage => ({
      id: message.id,
      sender: message.role === "user" ? "user" : "telya",
      text: message.paymentId ? "" : message.content,
      timestamp: "",
      ...(message.paymentId ? { paymentId: message.paymentId } : message.link ? { link: message.link } : {}),
    }))];
  }

  async function showWaiting(only: string | null = null): Promise<boolean> {
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) return false;
    const found = await loadWaiting(guard, await captureOperationRequest(guard), only).catch(() => null);
    if (!found) return false;
    setWaiting(null);
    appendTelya("Here it is. Nothing moves until you approve it.", found.review, found.label, guard);
    return true;
  }

  async function openPasskey(
    config: SmartAccountPublicConfig,
    guard: SessionRequestGuard,
    request: AuthenticatedRequest,
  ): Promise<ConnectedSmartAccount> {
    let account: ConnectedSmartAccount;
    try {
      account = await connectSmartAccount(kitRef.current ?? createBrowserSmartAccountKit(config));
    } catch (error) {
      throw new Error(passkeyMessage(error));
    }
    if (!await verifyRestoredAccountOwnership(account, request)) {
      throw new Error("That passkey belongs to a different account. Nothing moved.");
    }
    if (guard.isActive()) {
      setSmartAccount(account);
      window.dispatchEvent(new Event("telya:passkey-connected"));
    }
    return account;
  }

  /** Connect this device's passkey without leaving the conversation. */
  async function connectPasskey() {
    const guard = sessionGuardRef.current;
    const config = configRef.current;
    if (!guard?.isActive() || connecting || !config) return;
    setConnecting(true);
    try {
      await openPasskey(config, guard, await captureOperationRequest(guard));
    } catch (error) {
      appendTelya(error instanceof Error ? error.message : "The passkey step didn’t finish.", undefined, undefined, guard, { link: { label: "Account setup", href: "/onboarding" } });
    } finally {
      if (guard.isActive()) setConnecting(false);
    }
  }

  async function baseProviderFor(sender: string): Promise<Eip1193Provider> {
    const wallet = wallets.find((candidate) => candidate.address.toLowerCase() === sender.toLowerCase());
    if (!wallet) {
      connectWallet({ suggestedAddress: sender });
      throw new Error(`Reconnect the Base wallet ending ${sender.slice(-4)}, then approve again. Nothing moved.`);
    }
    // An already proved wallet does not need another signature.
    if (!wallet.linked) await wallet.loginOrLink();
    await wallet.switchChain(84_532);
    const provider = await wallet.getEthereumProvider();
    const accounts = await provider.request({ method: "eth_accounts" });
    if (!Array.isArray(accounts) || !accounts.some((address) =>
      typeof address === "string" && address.toLowerCase() === sender.toLowerCase())) {
      throw new Error(`Switch your wallet to the account ending ${sender.slice(-4)}, then approve again. Nothing moved.`);
    }
    return { request: ({ method, params }) => provider.request({ method, ...(params ? { params: [...params] } : {}) }) };
  }

  /** Approve Circle for this exact amount, then ask for the same payment again. */
  async function allowCircle(id: string, amount: string, paymentRequest: PaymentRequest) {
    const guard = sessionGuardRef.current;
    const owner = balances.find((balance) => balance.network === "base")?.address;
    if (!guard?.isActive() || busyRef.current || !owner) return;
    busyRef.current = true;
    setIsProcessing(true);
    let submitted = false;
    try {
      const provider = await baseProviderFor(owner);
      await approveBaseCctpAllowance({ provider, sender: owner, amount, onSubmitted: () => { submitted = true; } });
      if (!guard.isActive()) return;
      setMessages((previous) => previous.map((message) => {
        if (message.id !== id) return message;
        const { allowance: _used, ...rest } = message;
        return rest;
      }));
      await reviewPayment(paymentRequest, await captureOperationRequest(guard), guard,
        (text, extra, review, label) => appendTelya(text, review, label, guard, extra));
    } catch (error) {
      appendTelya(submitted
        ? "Your wallet sent the permission, but it isn’t confirmed yet. Wait a moment and ask again."
        : declinedInWallet(error) ? "You declined in your wallet, so nothing changed."
        : error instanceof Error ? error.message : "The permission wasn’t given. Nothing moved.", undefined, undefined, guard);
    } finally {
      busyRef.current = false;
      if (guard.isActive()) setIsProcessing(false);
    }
  }

  /** A completed payment changes the balance the user is looking at. */
  async function refreshBalancesAfter(result: PaymentExecutionResult): Promise<PaymentExecutionResult> {
    const guard = sessionGuardRef.current;
    window.dispatchEvent(new Event("telya:payment-changed"));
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
    extra: MessageExtra = {},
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
      body: JSON.stringify({ message: text, ...(conversationRef.current ? { conversationId: conversationRef.current } : {}) }),
    });
    const payload = await response.json() as {
      conversation?: { id?: unknown };
      message?: { id?: unknown };
    };
    if (!guard.isActive()) return null;
    const nextConversationId = conversationRef.current ?? payload.conversation?.id;
    if (!response.ok || typeof nextConversationId !== "string" || typeof payload.message?.id !== "string") {
      throw new Error("The authenticated conversation could not be saved.");
    }
    conversationRef.current = nextConversationId;
    setConversationId(nextConversationId);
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
        // No hash was saved. The server searches Base first: it either finds the transfer or proves none left.
        const path = review.routeId === "base_to_base" ? "/api/payments/base/direct" : "/api/payments/base/cctp/authorize";
        const response = await request(`${path}?id=${encodeURIComponent(review.id)}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
        const payload: unknown = await response.json();
        const found = alreadySubmittedHash(payload);
        if (!found) {
          if (!response.ok) throw new Error(apiMessage(payload, "I couldn’t check that just now. Nothing new was sent."));
          noteNothingLeft(review.id);
          throw new ClearToRetryError("I checked Base. This one never left your wallet, so you can approve it again.");
        }
        transactionHash = found;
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
    // Approving is the only step a person should see. If this device has no
    // passkey session yet, it is opened as part of the same press.
    let account = smartAccount;
    if (review.sourceNetwork === "stellar") {
      if (!config) throw new Error("Stellar isn’t reachable right now. Nothing moved. Please try again.");
      account ??= await openPasskey(config, guard, request);
    }
    return executeConversationPayment(review, {
      config,
      smartAccount: account,
      request,
      createKit: createBrowserSmartAccountKit,
      restoreAccount: restoreSmartAccount,
      submitTransfer: submitStellarUsdcTransfer,
      submitCctpBurn: submitStellarCctpBurn,
      getBaseProvider: baseProviderFor,
      submitBaseTransfer: submitBaseUsdcTransfer,
      submitBaseCctpBurn,
    });
  }

  /** Once the account is ready, bring up the card for a payment the person already pressed. Approving stays theirs. */
  function startReview() {
    const draft = reviewRef.current;
    if (!draft || !restoredRef.current) return;
    reviewRef.current = null;
    setTimeout(() => { void actionsRef.current.send(draft, "text"); }, 60);
  }

  async function handleSendMessage(said: string, inputMode: "text" | "voice"): Promise<VoiceAnswer> {
    if (busyRef.current) return { text: "One moment, I’m still checking your last message.", endsTurn: false };
    busyRef.current = true;
    let spoken = "";
    let endsTurn = false;
    const respond = (text: string, extra: MessageExtra = {}, review?: PaymentReview, label?: string) => {
      spoken = text;
      // Anything that needs a press is on the screen behind, so voice steps aside.
      endsTurn = Boolean(review || extra.card || extra.allowance || extra.connect || extra.choices);
      appendTelya(text, review, label, sessionGuardRef.current ?? undefined, extra);
    };
    try {
      await exchange(said, inputMode, respond, (text) => { spoken = text; endsTurn = true; });
    } finally {
      busyRef.current = false;
    }
    return { text: spoken || "I couldn’t answer that. Please try again.", endsTurn };
  }

  async function exchange(
    said: string,
    inputMode: "text" | "voice",
    respond: (text: string, extra?: MessageExtra, review?: PaymentReview, label?: string) => void,
    respondQuietly: (text: string) => void,
  ) {
    // An answer to Telya's last question completes that request; the complete
    // wording is what is saved, shown and validated.
    const draft = draftRef.current;
    draftRef.current = null;
    const answered = finishCard(inputMode === "voice" ? readSpoken(said, names).text : said, messages[messages.length - 1]?.card) ?? (draft && continueDraft(draft, inputMode === "voice" ? readSpoken(said, names).text : said)) ?? said;
    const spoken = inputMode === "voice" ? readSpoken(answered, names) : null;
    if (spoken?.guess) {
      respond("Did I hear the name right? Press it and I’ll bring up the payment.", { choices: [spoken.guess] });
      return;
    }
    const text = ownTransferText(spoken?.text ?? answered, { stellar: smartAccount?.contractId ?? stellarAddress, base: baseAddress }) ?? spoken?.text ?? answered;
    setMessages((previous) => [...previous.map(({ choices: _answered, ...message }) => message), {
      id: crypto.randomUUID(), sender: "user", text, timestamp: "Just now",
    }]);
    if (!authReady || !authenticated) {
      respond(isPaymentText(text)
        ? "I can prepare that once you sign in. Nothing has moved."
        : "I’m Telya. I send USDC by username, track it until it arrives, and can give an AI agent a limited allowance. Sign in and we can start.",
      { link: { label: "How Telya works", href: "/docs/getting-started" } });
      if (authReady && isPaymentText(text)) goToSignIn(text);
      return;
    }
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) return;
    setIsProcessing(true);
    try {
      const request = await captureOperationRequest(guard);
      const saved = await persistUserMessage(text, guard, request);
      if (!saved || !guard.isActive()) return;
      if (asksForWaitingPayment(text) || isBareApproval(text)) {
        if (await showWaiting()) {
          if (!guard.isActive()) return;
          respondQuietly("Here it is. Approve it on the card. Saying yes never moves money.");
          return;
        }
        respond("Nothing is waiting for your approval. Tell me who to pay and how much, and I’ll bring up the card.");
        return;
      }
      const payee = readWho(text);
      if (payee) {
        if (payee === `@${username?.toLowerCase()}`) respond("That’s your own username. Who else is it for?", { card: { kind: "person", amount: "?" } });
        else respond(`How much for ${payee}?`, { card: { kind: "amount", to: payee } });
        return;
      }
      const ask = readAsk(text);
      if (ask?.kind === "email") { respond("", { card: { kind: "missing", to: ask.email, amount: ask.amount } }); return; }
      if (ask?.kind === "request") {
        if (username ?? stellarAddress) respond("", { card: { kind: "request", to: (username ?? stellarAddress)!, amount: ask.amount, people: ask.people } });
        else respond("Finish setting up your account first, so there is somewhere to be paid.");
        return;
      }
      const parsed = await resolveConversationIntent(
        text,
        inputMode,
        request,
      );
      if (!guard.isActive()) return;
      const wantsLink = /\b(?:by|with|make|create|send)\b.{0,12}\b(?:a )?link\b/i.test(text);
      if (wantsLink && parsed.kind !== "payment") {
        respond("Who is it for, and how much? They don’t need Telya to claim it.", { card: { kind: "missing", to: "A friend", amount: parsed.amount ?? null } });
        return;
      }
      const adding = /^(?:please\s+)?(?:add|save|invite)\b/i.test(text) ? text.toLowerCase().replace(/\b(?:please|add|save|invite|a|the|new|recipient|recipent|person|people|contact|friend|as|to)\b/g, " ").trim().replace(/^@/, "") : null;
      if (adding !== null && parsed.kind !== "payment") {
        if (!/^[a-z0-9_]{3,30}$/.test(adding)) { respond("You don’t need to add anyone before paying. Who is it for?", { card: { kind: "person", amount: "?" } }); return; }
        if (adding === username?.toLowerCase()) { respond("That’s your own username. Who else is it for?", { card: { kind: "person", amount: "?" } }); return; }
        const kept = await request("/api/contacts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: adding, preferredReceiveNetwork: null }) });
        if (kept.ok) {
          window.dispatchEvent(new Event("telya:people-changed"));
          respond(`@${adding} is saved. How much shall we send?`, { card: { kind: "amount", to: `@${adding}` } });
        } else respond(kept.status === 404 ? "" : "I couldn’t save that person just now.", kept.status === 404 ? { card: { kind: "missing", to: `@${adding}`, amount: null } } : {});
        return;
      }
      if (parsed.kind !== "payment" || !parsed.amount || !parsed.recipientInput) {
        if (parsed.kind === "clarification" && !parsed.blocked) {
          if (parsed.amount && !parsed.recipientInput) draftRef.current = { text, need: "recipient" };
          if (parsed.recipientInput && !parsed.amount) draftRef.current = { text, need: "amount" };
        }
        if (parsed.kind === "clarification" && !parsed.blocked && (parsed.recipientInput || parsed.amount)) {
          if (parsed.recipientInput && !parsed.amount) respond(`How much for ${parsed.recipientInput}?`, { card: { kind: "amount", to: parsed.recipientInput } });
          else respond(`Who gets the ${parsed.amount} USDC?`, { card: { kind: "person", amount: parsed.amount! } });
          return;
        }
        const response = await request("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(saved),
        });
        const reply = ((await response.json()) as { reply?: { text?: unknown; link?: unknown } }).reply;
        if (!guard.isActive()) return;
        if (typeof reply?.text !== "string") throw new Error("I couldn’t answer that just now.");
        const asked = askedAbout(reply.text, names);
        if (asked && !draftRef.current) draftRef.current = { text: `Send USDC to @${asked}`, need: "amount" };
        const link = parseLink(reply.link);
        respond(reply.text, link ? { link } : {});
        return;
      }

      await reviewPayment({
        text, inputMode, conversationId: saved.conversationId, messageId: saved.messageId,
        amount: parsed.amount, recipientInput: parsed.recipientInput,
        source: parsed.requestedSourceNetwork ?? null, destination: parsed.requestedDestinationNetwork ?? null,
        speed: "fast",
      }, request, guard, respond);
    } catch (error) {
      if (guard.isActive()) respond(error instanceof Error
        ? `${error.message} No payment has been submitted.`
        : "The request could not be verified. No payment has been submitted.");
    } finally {
      if (guard.isActive()) setIsProcessing(false);
    }
  }

  /** Ask the server for one exact review of this request, at the chosen speed. */
  async function reviewPayment(
    paymentRequest: PaymentRequest,
    request: AuthenticatedRequest,
    guard: SessionRequestGuard,
    respond: (text: string, extra?: MessageExtra, review?: PaymentReview, label?: string) => void,
  ): Promise<PaymentReview | null> {
    const { source, speed } = paymentRequest;
    const selectedWallet = source
      ? balances.find((balance) => balance.network === source && balance.status === "verified" &&
          (balance.network !== "stellar" || !smartAccount || balance.address === smartAccount.contractId))
      : undefined;
    const response = await request("/api/payments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": `conversation:${paymentRequest.messageId}${speed === "fast" ? ":fast" : ""}`,
      },
      body: JSON.stringify({
        conversationId: paymentRequest.conversationId,
        intentMessageId: paymentRequest.messageId,
        inputMode: paymentRequest.inputMode,
        selectedSourceWalletId: selectedWallet?.walletId ?? null,
        deviceStellarAccount: smartAccount?.contractId ?? null,
        ...(speed === "fast" ? { speed } : {}),
        intent: {
          amount: paymentRequest.amount,
          asset: "USDC",
          recipientInput: paymentRequest.recipientInput,
          requestedSourceNetwork: source,
          requestedDestinationNetwork: paymentRequest.destination,
        },
      }),
    });
    const payload: unknown = await response.json();
    if (!guard.isActive()) return null;
    const review = response.ok ? parsePaymentReview(payload) : null;
    if (review) {
      respond(review.explanation, { request: paymentRequest }, review, paymentRequest.recipientInput);
      return review;
    }
    const details = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    const need = details.status === "needs_clarification" && typeof details.question === "string"
      ? clarificationNeed(details.question)
      : null;
    if (need) draftRef.current = { text: paymentRequest.text, need };
    const permission = details.error === "base_approval_required"
      ? /exactly (\d+(?:\.\d{1,6})?) USDC/.exec(typeof details.message === "string" ? details.message : "")?.[1] ?? null
      : null;
    if (response.status === 503 && speed === "fast" && paymentRequest.source !== "stellar") {
      // Circle’s fast price is unavailable, so offer the free speed instead of nothing.
      return reviewPayment({ ...paymentRequest, speed: "standard" }, request, guard, respond);
    }
    if (permission) {
      respond(`Your money is on Base, so Circle carries it. First your wallet asks for permission, then for the payment. Permission moves nothing.`,
        { allowance: { amount: permission, request: paymentRequest } });
      return null;
    }
    if (need === "source") {
      const at = (network: "stellar" | "base") => balances.find((balance) => balance.network === network && balance.status === "verified" &&
        (network !== "stellar" || !smartAccount || balance.address === smartAccount.contractId))?.amount ?? null;
      const stellar = at("stellar");
      const base = at("base");
      // Stellar to Base is closed, so it is never offered.
      const toBase = paymentRequest.destination === "base" || /^0x/i.test(paymentRequest.recipientInput);
      respond(toBase ? "Stellar to Base isn’t available yet, so this one comes from your Base wallet. Press Base to continue."
        : `Which money? You have ${displayAmount(stellar ?? "0")} USDC on Stellar (seconds, no fee) and ${displayAmount(base ?? "0")} on Base (about a minute, tiny fee).`,
      { choices: toBase ? ["Base"] : ["Stellar", "Base"] });
      return null;
    }
    if (details.error === "recipient_unavailable" && username && paymentRequest.recipientInput.toLowerCase() === `@${username.toLowerCase()}`) {
      respond("That’s your own username, so there’s nobody to pay. Nothing moved.");
      return null;
    }
    if (details.error === "recipient_unavailable" && paymentRequest.recipientInput.startsWith("@")) {
      respond("", { card: { kind: "missing", to: paymentRequest.recipientInput, amount: paymentRequest.amount } });
      return null;
    }
    if (details.reason === "insufficient_balance" && source) {
      // Offer the other network only when it verifiably has enough.
      const other = source === "stellar" ? "base" : "stellar";
      const here = balances.find((balance) => balance.network === source && balance.status === "verified" &&
        (source !== "stellar" || !smartAccount || balance.address === smartAccount.contractId));
      const there = balances.find((balance) => balance.network === other && balance.status === "verified");
      const name = { stellar: "Stellar", base: "Base" } as const;
      const enough = there?.amount && Number(there.amount) >= Number(paymentRequest.amount) && !(other === "stellar" && paymentRequest.destination === "base");
      const alternative = paymentRequest.text.replace(new RegExp(`\\bfrom(\\s+my)?\\s+${source}\\b`, "i"), `from ${name[other]}`);
      respond(`You have ${displayAmount(here?.amount ?? "0")} USDC on ${name[source]}, so that isn’t enough.${enough ? ` You have ${displayAmount(there.amount!)} USDC on ${name[other]}.` : " Add money first, then try again."}`,
        enough && alternative !== paymentRequest.text ? { choices: [alternative] } : {});
      return null;
    }
    respond(apiMessage(
      payload,
      response.status === 503
        ? "I couldn’t check everything this payment needs just now. Nothing moved. Please try again."
        : "I couldn’t prepare that payment. Nothing moved.",
    ), {
      ...(need === "destination" ? { choices: ["Stellar", "Base"] } : {}),
      ...(details.reason === "source_wallet_unavailable" ? { connect: source === "stellar" ? "passkey" as const : "base" as const } : {}),
    });
    return null;
  }

  /** Someone who isn't here yet can still be paid: the money waits in a link. */
  async function payByLink(to: string, amount: string) {
    const guard = sessionGuardRef.current;
    if (!guard?.isActive() || busyRef.current) return;
    const held = balances.find((balance) => balance.network === "stellar" && balance.status === "verified" && (!smartAccount || balance.address === smartAccount.contractId))?.amount ?? "0";
    if (Number(held) < Number(amount)) {
      appendTelya(`Links are paid from Stellar, and you have ${displayAmount(held)} USDC there. Move some first.`, undefined, undefined, guard, { choices: [`Move ${amount} USDC from Base to Stellar`] });
      return;
    }
    setIsProcessing(true);
    let address: string;
    try {
      address = (await createLink({ amount, name: to, from: username ?? "" })).address;
    } catch (error) {
      setIsProcessing(false);
      appendTelya(error instanceof Error ? error.message : "The link couldn’t be made. Nothing moved.", undefined, undefined, guard);
      return;
    }
    setIsProcessing(false);
    await handleSendMessage(`Send ${amount} USDC from Stellar to ${address} on Stellar`, "text");
  }

  /** Price the same request the other way. The earlier card is replaced, never approved. */
  async function changeSpeed(message: ChatMessage, speed: "fast" | "standard") {
    const guard = sessionGuardRef.current;
    if (!guard?.isActive() || busyRef.current || !message.request) return;
    busyRef.current = true;
    setIsProcessing(true);
    try {
      await reviewPayment({ ...message.request, speed }, await captureOperationRequest(guard), guard, (text, extra = {}, review, label) => {
        if (review && message.review && review.id !== message.review.id) { hideWaiting(message.review.id); carryRefusal(message.review.id, review.id); }
        setMessages((previous) => [...previous.filter((item) => item.id !== message.id), {
          id: crypto.randomUUID(), sender: "telya", text, timestamp: "Just now",
          ...(review ? { review } : {}), ...(label ? { recipientLabel: label } : {}), ...extra,
        }]);
      });
    } catch {
      appendTelya("I couldn’t price that just now. Nothing moved.", undefined, undefined, guard);
    } finally {
      busyRef.current = false;
      if (guard.isActive()) setIsProcessing(false);
    }
  }

  async function refreshBalances() {
    const guard = sessionGuardRef.current;
    if (guard?.isActive()) await loadBalances(guard, await captureOperationRequest(guard)).catch(() => undefined);
  }

  function newChat() {
    if (busyRef.current) return;
    draftRef.current = null;
    conversationRef.current = null;
    setConversationId(null);
    setMessages(resetConversationSession().messages);
  }

  async function openChat(id: string) {
    setHistoryOpen(false);
    const guard = sessionGuardRef.current;
    if (busyRef.current || !guard?.isActive()) return;
    busyRef.current = true;
    setIsProcessing(true);
    draftRef.current = null;
    try {
      const saved = await fetchChat(id, await captureOperationRequest(guard));
      if (!saved) throw new Error();
      if (!guard.isActive()) return;
      conversationRef.current = id;
      setConversationId(id);
      setMessages(saved);
    } catch {
      appendTelya("That chat couldn’t be opened. Please try again.", undefined, undefined, guard);
    } finally {
      busyRef.current = false;
      setIsProcessing(false);
    }
  }

  async function currentRequest(): Promise<AuthenticatedRequest> {
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) throw new Error("Please sign in first.");
    return captureOperationRequest(guard);
  }

  async function transcribe(audio: Blob): Promise<string> {
    const form = new FormData();
    if (names.length) form.append("names", names.slice(0, 20).join(","));
    if (preferences.anyLanguage) form.append("language", "auto");
    form.append("audio", audio, audio.type === "audio/mp4" ? "voice.m4a" : "voice.webm");
    const response = await (await currentRequest())("/api/voice/transcribe", { method: "POST", body: form });
    const payload = await response.json() as { text?: unknown };
    if (!response.ok || typeof payload.text !== "string") throw new Error("I couldn’t hear that. Voice is unavailable right now, but you can type.");
    return payload.text;
  }

  function talk() {
    if (!authReady) return;
    if (!authenticated) goToSignIn();
    else setTalking(true);
  }
  const actionsRef = useRef({ talk, newChat, send: handleSendMessage, onReceive, refresh: refreshBalances, connect: connectPasskey, open: openChat });
  actionsRef.current = { talk, newChat, send: handleSendMessage, onReceive, refresh: refreshBalances, connect: connectPasskey, open: openChat };
  useEffect(() => {
    const onTalk = () => actionsRef.current.talk();
    const onCleared = () => actionsRef.current.newChat();
    window.addEventListener("telya:talk", onTalk);
    window.addEventListener("telya:chats-cleared", onCleared);
    return () => {
      window.removeEventListener("telya:talk", onTalk);
      window.removeEventListener("telya:chats-cleared", onCleared);
    };
  }, []);
  useEffect(() => {
    if (!authReady) return;
    if (!authenticated) return;
    const draft = takeDraft();
    const go = takeReview();
    if (draft && go) { reviewRef.current = draft; startReview(); }
    else if (draft) prefillPayment(draft);
    const url = new URL(window.location.href);
    const start = url.searchParams.get("start");
    if (!start) return;
    url.searchParams.delete("start");
    window.history.replaceState(null, "", url);
    if (start === "receive") actionsRef.current.onReceive?.();
    if (start === "ask") void actionsRef.current.send("What can you do?", "text");
  }, [authReady, authenticated]);
  useEffect(() => {
    const onLinked = () => { void actionsRef.current.refresh(); };
    const onConnect = () => { void actionsRef.current.connect(); };
    const onNew = () => actionsRef.current.newChat();
    const onOpen = (event: Event) => {
      const id = (event as CustomEvent<unknown>).detail;
      if (typeof id === "string" && UUID.test(id)) void actionsRef.current.open(id);
    };
    window.addEventListener("telya:new-chat", onNew);
    window.addEventListener("telya:open-chat", onOpen);
    window.addEventListener("telya:wallet-linked", onLinked);
    window.addEventListener("telya:connect-passkey", onConnect);
    return () => {
      window.removeEventListener("telya:new-chat", onNew);
      window.removeEventListener("telya:open-chat", onOpen);
      window.removeEventListener("telya:wallet-linked", onLinked);
      window.removeEventListener("telya:connect-passkey", onConnect);
    };
  }, []);

  const stellarBalances = balances.filter((balance) => balance.network === "stellar" && balance.status === "verified");
  // Show the account this device can spend from, not another one with the same owner.
  const stellarBalance = stellarBalances.find((balance) => balance.address === smartAccount?.contractId) ?? stellarBalances[0];
  const otherStellar = smartAccount && stellarBalances.length > 1
    ? stellarBalances.find((balance) => balance.address !== smartAccount.contractId && Number(balance.amount) > 0)
    : undefined;
  const baseBalance = balances.find((balance) => balance.network === "base" && balance.status === "verified");
  const shown = (balance: VerifiedBalance | undefined) => balance?.amount
    ? preferences.hideBalances ? "* * * *" : `${displayAmount(balance.amount)} USDC`
    : balancesLoading ? "Checking…" : "Unavailable";
  // Add exact atomic units, so a total never drifts from what each network holds.
  const known = [stellarBalance, baseBalance].flatMap((balance) => balance?.amount ? [balance.amount] : []);
  const total = preferences.hideBalances ? "* * * *" : known.length === 0
    ? balancesLoading ? "Checking…" : "Unavailable"
    : `${addAmounts(known)} USDC`;
  const noteLink = (review: PaymentReview, result: PaymentExecutionResult) => {
    if (result.status === "completed" && findLink(review.recipientAddress)) setPaidLinks((before) => [...before, review.id]);
    return result;
  };
  const started = messages.length > 1;
  const baseLinked = balances.some((balance) => balance.network === "base");
  const cardFor = (review: PaymentReview, label: string, onCancel: () => void, message?: ChatMessage) => (
    <PaymentReviewCard
      review={review}
      recipientLabel={label}
      canAuthorize={Boolean(authenticated && (review.sourceNetwork !== "base" || wallets.length > 0))}
      onConnect={() => { if (review.sourceNetwork === "base") connectWallet(); else void connectPasskey(); }}
      onConfirm={async () => noteLink(review, await refreshBalancesAfter(await confirmPayment(review)))}
      onRefresh={async (transactionHash) => noteLink(review, await refreshBalancesAfter(await reconcilePayment(review, transactionHash)))}
      onCancel={onCancel}
      {...(message?.request && review.routeId === "base_to_stellar" ? { onSpeed: (speed: "fast" | "standard") => { void changeSpeed(message, speed); } } : {})}
    />
  );
  // A guest gets a wallet that really works, not a locked door.
  if (authReady && !authenticated) return <DemoHome />;
  return (
    <div className={`talk ${started ? "started" : ""} ${!authenticated || hasAccount ? "member" : ""}`}>
      <div className="talk-bar">
        {authenticated ? <details className="wallet-menu">
          <summary aria-label="Balances"><span>Balance</span><strong className="tabular">{total}</strong><ChevronDown aria-hidden="true" /></summary>
          <dl>
            <div><dt>Stellar</dt><dd className="tabular">{shown(stellarBalance)}</dd></div>
            <div><dt>Base</dt><dd className="tabular">{balances.length > 0 && !baseLinked
              ? <button type="button" className="text-link" disabled={linkingBase} onClick={onLinkBase}>{linkingBase ? "Linking…" : "Link a wallet"}</button>
              : shown(baseBalance)}</dd></div>
            {otherStellar && <p>Not counted: an older account of yours (…{otherStellar.address.slice(-4)}{preferences.hideBalances ? "" : `, ${displayAmount(otherStellar.amount ?? "0")} USDC`}). Its passkey works only where you made it.</p>}
            <button type="button" className="button quiet" onClick={onReceive}>Add money</button>
          </dl>
        </details> : <p className="guest-note">You’re looking around. Sign in to see your money.</p>}
        {authenticated && <button type="button" className="chats-button" onClick={() => setHistoryOpen(true)} ><History aria-hidden="true" />Past chats</button>}
        {started && <button type="button" className="chats-button" onClick={newChat} ><SquarePen aria-hidden="true" />New</button>}
      </div>
      <div className="conversation-stream" role="log" aria-label="Conversation" ref={streamRef}>
        {authenticated && !started && <PendingClaim />}
        {authenticated && !started && <ReceivedStrip />}
        {waiting && !started && (
          <div className="waiting-strip">
            <span><strong>{displayAmount(waiting.review.expectedRecipientAmount)} USDC</strong> is waiting for your approval</span>
            <button type="button" onClick={() => { void showWaiting(waiting.review.id); }}>Review</button>
            <button type="button" className="icon-button" aria-label="Not now" onClick={() => { hideWaiting(waiting.review.id); setWaiting(null); }}><X aria-hidden="true" /></button>
          </div>
        )}
        {!started && (
          <div className="welcome">
            {authenticated && hasAccount ? (
              <div className="home-grid">
                <section className="wallet" aria-label="Your balance">
                  <p>Hi {username ? username.replaceAll("_", " ").trim() : "there"}, you have
                    <button type="button" className="wallet-eye" aria-pressed={preferences.hideBalances} aria-label={preferences.hideBalances ? "Show my balance" : "Hide my balance"}
                      onClick={() => changePreferences({ hideBalances: !preferences.hideBalances })}>{preferences.hideBalances ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></p>
                  <strong className="tabular">{total}</strong>
                  <dl><div><dt><StellarLogo />Stellar</dt><dd className="tabular">{shown(stellarBalance)}</dd></div>
                    <div><dt><BaseLogo />Base</dt><dd className="tabular">{baseLinked ? shown(baseBalance) : "Not linked"}</dd></div></dl>
                  <div className="wallet-do">
                    <button type="button" onClick={() => appendTelya("Who are you paying?", undefined, undefined, sessionGuardRef.current ?? undefined, { card: { kind: "person", amount: "?" } })}>Send</button>
                    <button type="button" onClick={onReceive}>Add money</button>
                    <button type="button" onClick={() => appendTelya("They don’t need Telya. They just open the link.", undefined, undefined, sessionGuardRef.current ?? undefined, { card: { kind: "missing", to: "A friend", amount: null } })}>Pay by link</button>
                    <button type="button" onClick={() => { void handleSendMessage("Request money", "text"); }}>Request</button>
                    <a href="/connect">AI apps</a>
                    {baseLinked && Number(baseBalance?.amount ?? 0) > 0 && <button type="button" onClick={() => prefillPayment("Move 2 USDC from Base to Stellar")}>Base to Stellar</button>}
                  </div>
                  {otherStellar && <small>An older account (…{otherStellar.address.slice(-4)}) is not counted.</small>}
                </section>
                <PayPeople names={names.filter((name) => name !== username)} />
                <MoneyInOut hidden={preferences.hideBalances} />
                <HomeFeed hidden={preferences.hideBalances} />
                <OpenLinks backTo={smartAccount?.contractId ?? stellarAddress} />
              </div>
            ) : !authReady ? <div className="home-wait" role="status" aria-label="Loading" /> : authenticated ? <h1>Almost there.</h1> : (
              <h1>Look around.</h1>
            )}
            {authenticated && !hasAccount
              ? <><p>One thing first: secure your account with your fingerprint, face or PIN. It takes a few seconds.</p>
                  <a className="button big" href="/onboarding">Finish setting up</a></>
              : null}
          </div>
        )}
        {(started ? messages : []).map((message, index) => index === 0 && message.id === conversationWelcome.id ? null : (
          <div key={message.id} className={`stream-item ${message.sender}`}>
            {message.text && <div className="stream-bubble"><p className="bubble-text" title={message.text}>{message.text.replace(/\b(0x[0-9a-f]{4}|[CG][A-Z2-7]{5})(?:[0-9a-f]{30}|[A-Z2-7]{44})([0-9a-fA-F]{6}|[A-Z2-7]{6})\b/gi, "$1…$2")}</p></div>}
            {message.paymentId && <PaymentPeek id={message.paymentId} request={currentRequest} onReview={(id) => { void showWaiting(id); }} />}
            {message.review && message.recipientLabel && cardFor(message.review, message.recipientLabel,
              () => setMessages((previous) => previous.filter((item) => item.id !== message.id)), message)}
            {message.allowance && <button type="button" className="button" disabled={isProcessing}
              onClick={() => { void allowCircle(message.id, message.allowance!.amount, message.allowance!.request); }}>Allow {message.allowance.amount} USDC</button>}
            {message.allowance && Number(message.allowance.amount) < EASY_LIMIT && <button type="button" className="button quiet" disabled={isProcessing}
              onClick={() => { void allowCircle(message.id, String(EASY_LIMIT), message.allowance!.request); }}>Allow up to {EASY_LIMIT} USDC</button>}
            {message.allowance && Number(message.allowance.amount) < EASY_LIMIT && <p className="allow-note">The first is for this payment only. The second lets Circle take up to {EASY_LIMIT} USDC in total, so your next payments skip this popup. You still approve each payment.</p>}
            {message.connect && <button type="button" className="button" disabled={linkingBase || connecting}
              onClick={() => { if (message.connect === "base") onLinkBase?.(); else void connectPasskey(); }}>
              {message.connect === "base" ? linkingBase ? "Linking…" : "Link a Base wallet" : connecting ? "Connecting…" : "Connect passkey"}</button>}
            {message.card?.kind === "amount" && <AmountCard to={message.card.to} balances={{ stellar: stellarBalance?.amount ?? null, base: baseBalance?.amount ?? null }} disabled={isProcessing} onSay={(text) => { void handleSendMessage(text, "text"); }} />}
            {message.card?.kind === "person" && <PersonCard amount={message.card.amount} people={names.filter((name) => name !== username)} disabled={isProcessing} onSay={(text) => { void handleSendMessage(text, "text"); }} />}
            {message.card?.kind === "missing" && <MissingCard to={message.card.to} amount={message.card.amount} busy={isProcessing} onLink={(amount) => { if (message.card?.kind === "missing") void payByLink(message.card.to, amount); }} onOther={() => prefillPayment(`Send ${message.card?.kind === "missing" ? message.card.amount ?? "1" : "1"} USDC to @`)} />}
            {message.card?.kind === "request" && <RequestCard to={message.card.to} amount={message.card.amount} people={message.card.people} />}
            {message.review && paidLinks.includes(message.review.id) && findLink(message.review.recipientAddress) && <LinkCard link={findLink(message.review.recipientAddress)!} backTo={smartAccount?.contractId ?? stellarAddress} onBack={() => { void refreshBalances(); }} />}
            {message.choices && (
              <div className="stream-choices">
                {message.choices.map((choice) => (
                  <button key={choice} type="button" className="button quiet" disabled={isProcessing}
                    onClick={() => { void handleSendMessage(choice, "text"); }}>{(choice === "Stellar" || choice === "Base") && <NetworkLogo network={choice === "Stellar" ? "stellar" : "base"} />}{choice}</button>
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
        <VoiceComposer onSend={(text) => { void handleSendMessage(text, "text"); }} onTalk={talk} isProcessing={isProcessing} />
        <p className="composer-note">Nothing moves until you approve it.</p>
      </div>
      <ChatHistory open={historyOpen} currentId={conversationId} request={currentRequest}
        onOpen={(id) => { void openChat(id); }} onClose={() => setHistoryOpen(false)}
        onDeleted={(id) => { if (id === conversationRef.current) newChat(); }} />
      {talking && authenticated && <VoiceOverlay name={username} transcribe={transcribe} onClose={() => setTalking(false)}
        ask={(text) => handleSendMessage(text, "voice")} />}
    </div>
  );
}
