"use client";

import { useEffect, useRef, useState } from "react";
import { CopyAddress } from "../components/receive-card";
import Link from "next/link";
import { useConnectWallet, usePrivy, useWallets } from "@privy-io/react-auth";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import type { SmartAccountKit } from "smart-account-kit";
import {
  connectSmartAccount,
  createBrowserSmartAccountKit,
  createSmartAccount,
  restoreSmartAccount,
  type ConnectedSmartAccount,
  type SmartAccountPublicConfig,
} from "../../stellar/smart-account";
import { validateUsername } from "../../domain/username";
import {
  BASE_SEPOLIA_TOKEN_MESSENGER,
  approveBaseCctpAllowance,
  estimateBaseCctpApprovalFee,
  normalizeBaseUsdcAmount,
  type Eip1193Provider,
} from "../../base/evm";
import { authenticatedFetch } from "../authenticated-fetch";
import { reconcileBaseWalletSession } from "../onboarding-base-wallet";
import {
  captureSessionAccessToken,
  createSessionRequestGuard,
  type SessionRequestGuard,
} from "../session-request-guard";
import { suggestUsername } from "../../domain/pending-payment";
import { Logo } from "../components/logo";
import { goToSignIn } from "../sign-in";
import { nextOnboardingStep, parseAccountSummary, passkeyMessage, type AccountSummary } from "../account-summary";
import { AccountExistsError, authorizeStellarDeployment } from "../stellar-deployment-authorization";

type OnboardingStep = "welcome" | "checking" | "unavailable" | "username" | "creating" | "ready" | "returning";
type SetupStage = "passkey" | "ownership" | "username" | "signin";

type UsernameStatus = "idle" | "checking" | "available" | "taken" | "reserved" | "invalid";

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function encodeBase64Url(value: ArrayBuffer): string {
  const raw = String.fromCharCode(...new Uint8Array(value));
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export default function OnboardingPage() {
  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) {
    return (
      <main className="onboarding-main">
        <div className="onboarding-card welcome-card" role="alert">
          <h1>Sign-in is temporarily unavailable.</h1>
          <p className="card-subtitle">Telya cannot verify your identity until the Testnet sign-in service is configured.</p>
          <Link href="/">Return to Telya</Link>
        </div>
      </main>
    );
  }
  return <OnboardingFlow />;
}

function OnboardingFlow() {
  const { ready: authReady, authenticated, logout, user, getAccessToken } = usePrivy();
  const [step, setStep] = useState<OnboardingStep>("welcome");
  const [usernameInput, setUsernameInput] = useState("");
  const [debouncedUsername, setDebouncedUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>("idle");
  const [usernameFeedback, setUsernameFeedback] = useState("");
  const [account, setAccount] = useState<ConnectedSmartAccount | null>(null);
  const [claimedUsername, setClaimedUsername] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [setupStage, setSetupStage] = useState<SetupStage>("passkey");
  const [existing, setExisting] = useState<AccountSummary | null>(null);
  const [retry, setRetry] = useState(0);
  const emailRef = useRef<string | null>(null);
  emailRef.current = user?.email?.address ?? null;
  const kitRef = useRef<SmartAccountKit | null>(null);
  const configRef = useRef<SmartAccountPublicConfig | null>(null);
  const creationRef = useRef(false);
  const sessionGuardRef = useRef<SessionRequestGuard | null>(null);

  async function bindWalletToIdentity(
    connected: ConnectedSmartAccount,
    tokenProvider: () => Promise<string>,
    guard: SessionRequestGuard,
  ): Promise<void> {
    if (!guard.isActive()) throw new Error("Authenticated session changed.");
    const challengeResponse = await authenticatedFetch(
      "/api/wallets/stellar/challenge",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractId: connected.contractId, credentialId: connected.credentialId }),
      },
      tokenProvider,
    );
    if (!guard.isActive()) throw new Error("Authenticated session changed.");
    if (!challengeResponse.ok) throw new Error("Wallet verification is unavailable. Your account was not linked to your sign-in.");
    const challenge = await challengeResponse.json() as {
      challenge: string; proofToken: string; rpId: string;
    };
    const credential = await navigator.credentials.get({
      publicKey: {
        challenge: decodeBase64Url(challenge.challenge),
        rpId: challenge.rpId,
        allowCredentials: [{ id: decodeBase64Url(connected.credentialId), type: "public-key" }],
        userVerification: "required",
        timeout: 120_000,
      },
    });
    if (!guard.isActive()) throw new Error("Authenticated session changed.");
    if (!(credential instanceof PublicKeyCredential) ||
        !(credential.response instanceof AuthenticatorAssertionResponse)) {
      throw new Error("Passkey verification was not completed.");
    }
    const assertion = {
      id: credential.id,
      response: {
        authenticatorData: encodeBase64Url(credential.response.authenticatorData),
        clientDataJSON: encodeBase64Url(credential.response.clientDataJSON),
        signature: encodeBase64Url(credential.response.signature),
      },
    };
    const bindResponse = await authenticatedFetch(
      "/api/wallets/stellar/bind",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proofToken: challenge.proofToken, assertion }),
      },
      tokenProvider,
    );
    if (!guard.isActive()) throw new Error("Authenticated session changed.");
    if (!bindResponse.ok) throw new Error("Passkey ownership could not be verified for this sign-in.");
  }

  useEffect(() => {
    sessionGuardRef.current?.cancel();
    sessionGuardRef.current = null;
    creationRef.current = false;
    setAccount(null);
    setClaimedUsername("");
    setUsernameInput("");
    setDebouncedUsername("");
    setUsernameStatus("idle");
    setUsernameFeedback("");
    setErrorMessage(null);
    kitRef.current = null;
    configRef.current = null;
    setExisting(null);
    setStep(authReady && authenticated ? "checking" : "welcome");
    if (!authReady || !authenticated) return;
    const guard = createSessionRequestGuard();
    sessionGuardRef.current = guard;
    return () => {
      guard.cancel();
      if (sessionGuardRef.current === guard) sessionGuardRef.current = null;
    };
  }, [authReady, authenticated, retry]);

  // Initialize SmartAccountKit
  useEffect(() => {
    if (!authReady || !authenticated) return;
    const currentGuard = sessionGuardRef.current;
    if (!currentGuard?.isActive()) return;
    const guard = currentGuard;

    async function init() {
      try {
        const tokenProvider = await captureSessionAccessToken(getAccessToken, guard);
        const [response, accountResponse] = await Promise.all([
          fetch("/api/stellar/config", { cache: "no-store" }),
          authenticatedFetch("/api/account", { cache: "no-store" }, tokenProvider),
        ]);
        const summary = accountResponse.ok ? parseAccountSummary(await accountResponse.json()) : null;
        if (!guard.isActive()) return;
        setExisting(summary);
        setStep(response.ok ? nextOnboardingStep(summary) : "unavailable");
        // Offer a name from the email so there is nothing to think up. It is still checked and editable.
        if (summary && !summary.username) setUsernameInput((current) => current || suggestUsername(emailRef.current));
        if (!response.ok || !summary) return;
        const config = (await response.json()) as SmartAccountPublicConfig;
        if (!guard.isActive()) return;
        configRef.current = config;
        const kit = createBrowserSmartAccountKit(config);
        kitRef.current = kit;

        // Check if there is an existing restored account with a durable claim on server
        const restored = await restoreSmartAccount(kit);
        if (guard.isActive() && restored) {
          try {
            const lookupRes = await authenticatedFetch(
              `/api/usernames/lookup?account=${encodeURIComponent(restored.contractId)}`,
              { cache: "no-store" },
              tokenProvider,
            );
            const lookupData = await lookupRes.json();
            if (guard.isActive() && lookupRes.ok && lookupData.found && lookupData.username) {
              setAccount(restored);
              setClaimedUsername(lookupData.username);
              setStep("ready");
            }
          } catch {
            // lookup network error
          }
        }
      } catch {
        // Without a verified answer, creation stays closed: this person may already have an account.
        if (guard.isActive()) setStep((current) => current === "checking" ? "unavailable" : current);
      }
    }

    void init();
  }, [authReady, authenticated, getAccessToken, retry]);

  // Debounce username input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedUsername(usernameInput.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [usernameInput]);

  // Check username availability
  useEffect(() => {
    if (!debouncedUsername) {
      setUsernameStatus("idle");
      setUsernameFeedback("");
      return;
    }

    const validation = validateUsername(debouncedUsername);
    if (!validation.valid) {
      setUsernameStatus(validation.error?.includes("reserved") ? "reserved" : "invalid");
      setUsernameFeedback(validation.error ?? "Invalid username");
      return;
    }

    let active = true;
    setUsernameStatus("checking");
    setUsernameFeedback("Checking availability...");

    async function checkAvailability() {
      try {
        const res = await fetch(
          `/api/usernames/check?username=${encodeURIComponent(debouncedUsername)}`,
        );
        const data = await res.json();
        if (!active) return;

        if (res.status === 503 || !res.ok) {
          // Fail closed
          setUsernameStatus("invalid");
          setUsernameFeedback(
            data.error || "Username registry is temporarily unavailable.",
          );
          return;
        }

        if (data.available) {
          setUsernameStatus("available");
          setUsernameFeedback(`@${data.normalized} is available!`);
        } else {
          if (data.error?.includes("reserved")) {
            setUsernameStatus("reserved");
            setUsernameFeedback(data.error);
          } else {
            setUsernameStatus("taken");
            setUsernameFeedback(
              data.error ?? `@${data.normalized} is already taken.`,
            );
          }
        }
      } catch {
        if (!active) return;
        // Fail closed on network failure
        setUsernameStatus("invalid");
        setUsernameFeedback(
          "Unable to check username availability. Please verify network connection.",
        );
      }
    }

    void checkAvailability();
    return () => {
      active = false;
    };
  }, [debouncedUsername]);

  // Handle Passkey smart account registration & atomic durable claim
  async function handleCreateAccount() {
    if (usernameStatus !== "available") return;
    if (!authReady) return;
    if (!authenticated) {
      setErrorMessage("Sign in to Telya first, then confirm your username and passkey account.");
      goToSignIn();
      return;
    }
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) return;
    setSetupStage("passkey");
    setStep("creating");
    setErrorMessage(null);

    const validation = validateUsername(debouncedUsername);
    if (!validation.valid) {
      setErrorMessage(validation.error ?? "Invalid username format.");
      setStep("username");
      return;
    }

    let kit = kitRef.current;
    if (!kit) {
      try {
        const response = await fetch("/api/stellar/config", { cache: "no-store" });
        if (response.ok) {
          const config = (await response.json()) as SmartAccountPublicConfig;
          configRef.current = config;
          kit = createBrowserSmartAccountKit(config);
          kitRef.current = kit;
        }
      } catch {
        // retry on demand
      }
    }

    if (!kit) {
      setErrorMessage("Passkey service is initializing. Please try again in a moment.");
      setStep("username");
      return;
    }

    if (creationRef.current) return;
    creationRef.current = true;
    try {
      const tokenProvider = await captureSessionAccessToken(getAccessToken, guard);
      const normalized = validation.normalized;
      // Reuse a deployed account after a claim/network failure; never deploy a
      // second account just because the user retries the same onboarding flow.
      let created = account;
      if (!created) {
        const config = configRef.current;
        if (!config) throw new Error("Stellar account configuration is unavailable.");
        const authorization = await authorizeStellarDeployment(tokenProvider);
        if (!guard.isActive()) return;
        const deploymentKit = createBrowserSmartAccountKit({
          ...config,
          relayerUrl: authorization.relayerUrl,
        });
        kitRef.current = deploymentKit;
        kit = deploymentKit;
        created = await createSmartAccount(deploymentKit, normalized);
      }
      if (!guard.isActive()) return;
      setAccount(created);

      // 2. Bind the authenticated Privy user to the live on-chain passkey signer.
      setSetupStage("ownership");
      // Deploying through this person's one-use authorization already linked the
      // account. Ask for another passkey approval only if that did not happen.
      const linked = await authenticatedFetch("/api/account", { cache: "no-store" }, tokenProvider)
        .then(async (response) => response.ok ? parseAccountSummary(await response.json()) : null)
        .catch(() => null);
      if (linked?.stellarAddress !== created.contractId) await bindWalletToIdentity(created, tokenProvider, guard);
      if (!guard.isActive()) return;

      // 3. Persist the atomic username claim only after wallet proof succeeds.
      setSetupStage("username");
      const claimRes = await authenticatedFetch("/api/usernames/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: normalized,
          smartAccountAddress: created.contractId,
        }),
      }, tokenProvider);

      const claimData = await claimRes.json();
      if (!guard.isActive()) return;
      if (!claimRes.ok || !claimData.success) {
        throw new Error(claimData.error || "Failed to persist username claim to registry.");
      }

      setAccount(created);
      setClaimedUsername(claimData.username || normalized);
      setStep("ready");
    } catch (err) {
      if (!guard.isActive()) return;
      setErrorMessage(passkeyMessage(err));
      if (err instanceof AccountExistsError) {
        setStep("returning");
        return;
      }
      setStep("username");
    } finally {
      creationRef.current = false;
    }
  }

  // Handle returning user passkey sign-in with durable server restoration
  async function handleSignIn() {
    setErrorMessage(null);
    if (!authReady) return;
    if (!authenticated) {
      goToSignIn();
      return;
    }
    const guard = sessionGuardRef.current;
    if (!guard?.isActive()) return;
    let kit = kitRef.current;
    if (!kit) {
      try {
        const response = await fetch("/api/stellar/config", { cache: "no-store" });
        if (response.ok) {
          const config = (await response.json()) as SmartAccountPublicConfig;
          configRef.current = config;
          kit = createBrowserSmartAccountKit(config);
          kitRef.current = kit;
        }
      } catch {
        // retry on demand
      }
    }

    if (!kit) {
      setErrorMessage("Passkey service is not ready. Please try again.");
      return;
    }

    try {
      const tokenProvider = await captureSessionAccessToken(getAccessToken, guard);
      setSetupStage("signin");
      setStep("creating");
      const connected = await connectSmartAccount(kit);
      if (!guard.isActive()) return;

      // Restore durable handle from server
      const lookupRes = await authenticatedFetch(
        `/api/usernames/lookup?account=${encodeURIComponent(connected.contractId)}`,
        { cache: "no-store" },
        tokenProvider,
      );
      const lookupData = await lookupRes.json();
      if (!guard.isActive()) return;

      if (!lookupRes.ok) {
        throw new Error("Account identity lookup is temporarily unavailable. Please try again.");
      }
      if (lookupData.found && lookupData.username) {
        setAccount(connected);
        setClaimedUsername(lookupData.username);
        setStep("ready");
      } else {
        await bindWalletToIdentity(connected, tokenProvider, guard);
        if (!guard.isActive()) return;
        setAccount(connected);
        setClaimedUsername("");
        setErrorMessage(
          "This passkey account is verified for your sign-in. Choose a unique handle to continue.",
        );
        setStep("username");
      }
    } catch (err) {
      if (!guard.isActive()) return;
      setErrorMessage(passkeyMessage(err));
      setStep("returning");
    }
  }

  return (
    <div className="onboarding-canvas">
      {/* Top Brand Bar */}
      <header className="onboarding-header shell">
        <Link href="/" aria-label="Telya home"><Logo /></Link>
        <span className="network-badge">
          <span className="status-dot pulse" aria-hidden="true" />
          Testnet
        </span>
      </header>

      {/* Main Container */}
      <main className="onboarding-main">
        {/* Step 1: Serene Welcome */}
        {step === "welcome" && (
          <div className="onboarding-card welcome-card">
            <h1>Move digital dollars with a touch.</h1>
            <p className="card-subtitle">
              Pick a username, then secure your account with the fingerprint, face or PIN you already use on this device.
            </p>

            {errorMessage && (
              <div className="onboarding-error-banner" role="alert">
                <ShieldAlert className="error-icon" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="onboarding-actions">
              <button type="button" className="cta-button primary" onClick={() => goToSignIn()} disabled={!authReady}>
                <span>{authReady ? "Continue" : "Loading…"}</span>
              </button>
              <p className="onboarding-hint">New or returning, start here. We will find your account.</p>
            </div>

            <div className="security-guarantee-row">
              <div className="guarantee-item">
                <Lock className="guarantee-icon" />
                <span>No 24-word seed phrase</span>
              </div>
              <div className="guarantee-item">
                <ShieldCheck className="guarantee-icon" />
                <span>Device passkey control</span>
              </div>
              <div className="guarantee-item">
                <CheckCircle2 className="guarantee-icon" />
                <span>Testnet fee sponsorship when available</span>
              </div>
            </div>
          </div>
        )}

        {step === "checking" && (
          <div className="onboarding-card" role="status">
            <Loader2 className="onboarding-spinner spinner" aria-hidden="true" />
            <h2>Finding your account</h2>
          </div>
        )}

        {step === "unavailable" && (
          <div className="onboarding-card" role="alert">
            <h2>We can’t check your account</h2>
            <p className="card-subtitle">Nothing was created. Check your connection and try again.</p>
            <div className="onboarding-actions">
              <button type="button" className="cta-button primary" onClick={() => setRetry((value) => value + 1)}>Try again</button>
            </div>
          </div>
        )}

        {step === "returning" && (
          <div className="onboarding-card">
            <span className="onboarding-avatar" aria-hidden="true">{(existing?.username ?? "t").slice(0, 2).toUpperCase()}</span>
            <h2>{existing?.username ? `Welcome back, @${existing.username}` : "Welcome back"}</h2>
            <p className="card-subtitle">Your account is already set up. Use the passkey you created it with.</p>
            {errorMessage && (
              <div className="onboarding-error-banner" role="alert">
                <ShieldAlert className="error-icon" />
                <span>{errorMessage}</span>
              </div>
            )}
            <div className="onboarding-actions">
              <button type="button" className="cta-button primary" onClick={() => { void handleSignIn(); }}>
                <Fingerprint className="btn-icon" /><span>Continue with passkey</span>
              </button>
              <button type="button" className="back-text-button" onClick={() => { void logout(); }}>
                Use a different email
              </button>
            </div>
            <p className="onboarding-hint">
              A passkey works only on the web address where it was made. An account created on another address
              can’t be opened here.
            </p>
          </div>
        )}

        {/* Step 2: Choose Username */}
        {step === "username" && (
          <div className="onboarding-card username-card">
            <h2>Choose your username</h2>
            <p className="card-subtitle">
              This is how people pay you. It belongs only to you, in any capitalization.
            </p>

            {errorMessage && (
              <div className="onboarding-error-banner" role="alert">
                <ShieldAlert className="error-icon" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="handle-input-box">
              <label htmlFor="username-input" className="input-label">
                Username
              </label>
              <div className="handle-field-wrapper">
                <span className="handle-at-symbol" aria-hidden="true">@</span>
                <input
                  id="username-input"
                  type="text"
                  className="handle-text-input"
                  placeholder="alex"
                  maxLength={30}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  autoFocus
                />
                <div className="handle-status-icon">
                  {usernameStatus === "checking" && <Loader2 className="spinner-icon" />}
                  {usernameStatus === "available" && <Check className="check-icon" />}
                  {(usernameStatus === "taken" || usernameStatus === "reserved" || usernameStatus === "invalid") && (
                    <X className="cross-icon" />
                  )}
                </div>
              </div>

              {/* Status Message */}
              {usernameFeedback && (
                <p className={`handle-feedback ${usernameStatus}`}>
                  {usernameFeedback}
                </p>
              )}

              {/* Canonical normalization hint */}
              {usernameInput.trim() && usernameInput.trim() !== usernameInput.trim().toLowerCase() && (
                <p className="normalization-hint">
                  Saved canonically as <strong>@{usernameInput.trim().toLowerCase()}</strong>
                </p>
              )}
            </div>

            <div className="onboarding-actions">
              <button
                type="button"
                className="cta-button primary"
                disabled={usernameStatus !== "available" || !authReady}
                onClick={handleCreateAccount}
              >
                <Fingerprint className="btn-icon" />
                <span>Create my account</span>
              </button>

              <button type="button" className="back-text-button" onClick={() => { void logout(); }}>
                Use a different email
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Passkey Creating State */}
        {step === "creating" && (
          <div className="onboarding-card creating-card">
            <h2>{setupStage === "signin" ? "Signing you in" : "Setting up your account"}</h2>
            <p className="card-subtitle">
              {setupStage === "signin"
                ? "Approve with your passkey."
                : "Approve with your fingerprint, face or PIN. Telya covers the network fee."}
            </p>
            {setupStage === "signin" ? (
              <Loader2 className="onboarding-spinner spinner" aria-label="Waiting" />
            ) : (
              <ol className="setup-steps" aria-live="polite">
                {([
                  ["passkey", "Securing your account", "Approve on your device"],
                  ["username", "Saving your username", "Almost there"],
                ] as const).map(([id, title, detail], index) => {
                  const at = ["passkey", "username"].indexOf(setupStage === "ownership" ? "passkey" : setupStage);
                  const state = index < at ? "done" : index === at ? "current" : "next";
                  return (
                    <li key={id} className={state}>
                      <span className="setup-mark" aria-hidden="true">
                        {state === "done" ? <Check /> : state === "current" ? <Loader2 className="spinner" /> : index + 1}
                      </span>
                      <span><strong>{title}</strong>{state === "current" && <small>{detail}</small>}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}

        {/* Step 4: Account Ready / Presentation Card */}
        {step === "ready" && account && (
          <div className="onboarding-card ready-card">
            <div className="ready-success-icon-wrap">
              <Check className="ready-success-icon" />
            </div>

            <h2>Your account is ready.</h2>
            <p className="card-subtitle">
              It opens with your passkey. Nothing to write down.
            </p>

            {/* Account Card (Family-Style) */}
            <div className="account-presentation-card">
              <div className="account-card-header">
                <div className="account-avatar">
                  <span>{claimedUsername.slice(0, 2).toUpperCase()}</span>
                </div>
                <div className="account-names">
                  <strong>@{claimedUsername}</strong>
                  <span className="account-tag">This is how people pay you</span>
                </div>
                <span className="network-mini-pill">Testnet</span>
              </div>

              <CopyAddress label="Username" value={`@${claimedUsername}`} />
              <CopyAddress label="Stellar address" value={account.contractId} />
            </div>

            <div className="onboarding-actions">
              <Link href="/app" className="cta-button primary">
                <span>Start using Telya</span>
                <ArrowRight className="btn-icon-right" />
              </Link>
              <nav className="first-jobs" aria-label="Give Telya its first job">
                <p>Or give Telya its first job</p>
                <Link href="/app?start=receive">Get test USDC</Link>
                <Link href="/app?start=ask">Ask what Telya can do</Link>
                <Link href="/app#agent-pass">Give an agent an allowance</Link>
              </nav>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
