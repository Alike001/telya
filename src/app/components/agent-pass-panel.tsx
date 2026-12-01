"use client";

import { useEffect, useRef, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import type { SmartAccountKit } from "smart-account-kit";
import {
  formatStellarAtomicAmount,
  parseAgentPassAuthorization,
  parsePersistedAgentPass,
  type PersistedAgentPass,
} from "../../domain/agent-pass-status";
import { explainAgentRefusal } from "../../domain/agent-error";
import { displayAmount } from "../../domain/pending-payment";
import { parseVerifiedBalances } from "./conversation-payment";
import { getExplorerUrl } from "../../domain/payment-timeline";
import {
  createStellarAgentPass,
  resumeAgentPass,
  revokeStellarAgentPass,
  type ActiveAgentPass,
} from "../../stellar/agent-pass";
import type { SmartAccountPublicConfig } from "../../stellar/smart-account";
import { createBrowserSmartAccountKit, restoreSmartAccount } from "../../stellar/smart-account";
import { authenticatedFetch } from "../authenticated-fetch";
import { goToSignIn } from "../sign-in";
import {
  captureSessionAccessToken,
  createSessionRequestGuard,
  type SessionRequestGuard,
} from "../session-request-guard";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { ConnectStrip } from "./demo-panels";
import { AgentConnect } from "./agent-connect";
import { encodePassKey } from "../../stellar/pass-key";
import { AgentPassSpendPanel } from "./agent-pass-spend-panel";
import { forgetAgentKey, loadAgentKey, saveAgentKey } from "./agent-key-store";
import { useHashView } from "./use-hash-view";
import { agentPassStatusView } from "./agent-pass-browser-session";

interface AgentPassPanelProps {
  readonly smartAccountAddress: string | null;
  readonly kit?: SmartAccountKit;
  readonly onKitChange?: (kit: SmartAccountKit) => void;
  readonly onClose?: () => void;
}

function timeLeft(ledgers: number): string {
  const minutes = Math.floor(ledgers * 5 / 60);
  return minutes >= 2880 ? `About ${Math.round(minutes / 1440)} days left` : minutes >= 120 ? `About ${Math.round(minutes / 60)} hours left`
    : minutes > 0 ? `About ${minutes} minutes left` : "Ending now";
}

export function AgentPassPanel(props: AgentPassPanelProps) {
  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) {
    return (
      <div className="agent-pass-panel" role="region" aria-label="Agent Pass Management">
        <div className="pass-empty-state">
          <Lock className="empty-icon" />
          <h3>Agent Passes Unavailable</h3>
          <p>Authenticated sign-in is not configured. Telya will not sponsor or report Agent Pass operations without it.</p>
        </div>
      </div>
    );
  }
  return <AuthenticatedAgentPassPanel {...props} />;
}

function AuthenticatedAgentPassPanel(props: AgentPassPanelProps) {
  const { ready, authenticated, getAccessToken } = usePrivy();
  if (!ready || !authenticated) {
    return (
      <div className="agent-pass-panel" role="region" aria-label="Agent Pass Management">
        <div className="pass-empty-state">
          <Lock className="empty-icon" />
          <h3>{ready ? "Sign In to Manage Agent Passes" : "Checking Sign-In"}</h3>
          <p>Agent Pass sponsorship requires both the authenticated Telya owner and the smart-account passkey.</p>
          {ready && <button type="button" className="cta-button primary" onClick={() => goToSignIn()}>Sign in</button>}
        </div>
      </div>
    );
  }
  return <AgentPassManagement {...props} getAccessToken={getAccessToken} />;
}

function AgentPassManagement({
  smartAccountAddress,
  kit,
  onKitChange,
  onClose,
  getAccessToken,
}: AgentPassPanelProps & {
  readonly getAccessToken: () => Promise<string | null>;
}) {
  const [pass, setPass] = useState<PersistedAgentPass | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [statusUnavailable, setStatusUnavailable] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [agentSpendSession, setAgentSpendSession] = useState<{
    readonly kit: SmartAccountKit;
    readonly pass: ActiveAgentPass;
    readonly tokenContract: string;
  } | null>(null);

  const [passKey, setPassKey] = useState<string | null>(null);
  // Only the device that made this pass holds its key, so only it can hand it to an agent.
  useEffect(() => {
    let current = true;
    setPassKey(null);
    if (pass?.status !== "active" || !agentSpendSession) return;
    void loadAgentKey(pass.smartAccount, pass).then((key) => {
      if (current && key) setPassKey(encodePassKey({ smartAccount: pass.smartAccount, ruleId: key.ruleId, secret: key.secret }));
    });
    return () => { current = false; };
  }, [agentSpendSession, pass]);
  const sessionRef = useRef(agentSpendSession);
  sessionRef.current = agentSpendSession;
  const hashView = useHashView();
  // Good news does not need to stay on screen.
  useEffect(() => {
    if (!successNotice) return;
    const timer = setTimeout(() => setSuccessNotice(null), 5_000);
    return () => clearTimeout(timer);
  }, [successNotice]);

  // Creation form state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [spendingLimitInput, setSpendingLimitInput] = useState("5");
  const [durationHours, setDurationHours] = useState(24);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const [funds, setFunds] = useState<string | null>(null);
  const sessionGuardRef = useRef<SessionRequestGuard | null>(null);

  // Money may have arrived since this tab was last open.
  useEffect(() => {
    if (hashView === "agent-pass" && smartAccountAddress) void loadFunds(sessionGuardRef.current, smartAccountAddress);
  }, [hashView, smartAccountAddress]);

  useEffect(() => { setSuccessNotice(null); }, [hashView]);

  async function captureOperationRequest(guard: SessionRequestGuard) {
    const tokenProvider = await captureSessionAccessToken(getAccessToken, guard);
    return (input: string, init: RequestInit = {}) =>
      authenticatedFetch(input, init, tokenProvider);
  }

  // Fetch active Agent Pass from API
  useEffect(() => {
    sessionGuardRef.current?.cancel();
    sessionGuardRef.current = null;
    setPass(null);
    setAgentSpendSession(null);
    setError(null);
    setStatusUnavailable(false);
    setSuccessNotice(null);
    setShowCreateModal(false);
    setIsLoading(false);
    setIsSubmitting(false);
    if (!smartAccountAddress) return;
    const guard = createSessionRequestGuard();
    sessionGuardRef.current = guard;
    setFunds(null);
    void fetchPass(guard, smartAccountAddress);
    void loadFunds(guard, smartAccountAddress);
    return () => {
      guard.cancel();
      if (sessionGuardRef.current === guard) sessionGuardRef.current = null;
    };
  }, [smartAccountAddress]);

  async function fetchPass(
    guard: SessionRequestGuard | null = sessionGuardRef.current,
    accountAddress: string | null = smartAccountAddress,
    operationRequest?: (input: string, init?: RequestInit) => Promise<Response>,
  ) {
    if (!accountAddress || !guard?.isActive()) return;
    setIsLoading(true);
    setError(null);
    setStatusUnavailable(false);
    try {
      const request = operationRequest ?? await captureOperationRequest(guard);
      const res = await request(`/api/stellar/agent-passes/${accountAddress}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data: unknown = await res.json();
        const parsed = parsePersistedAgentPass(data);
        if (!parsed || parsed.smartAccount !== accountAddress) {
          throw new Error("Agent Pass status evidence could not be verified.");
        }
        if (!guard.isActive()) return;
        setStatusUnavailable(false);
        setPass(parsed);
        if (parsed.status !== "active") { setAgentSpendSession(null); void forgetAgentKey(accountAddress); }
        else await resumeFromThisDevice(guard, parsed);
      } else if (res.status === 404) {
        if (!guard.isActive()) return;
        setStatusUnavailable(false);
        setPass(null);
        setAgentSpendSession(null);
      } else {
        throw new Error("Agent Pass status is unavailable. Please retry.");
      }
    } catch {
      if (!guard.isActive()) return;
      setPass(null);
      setAgentSpendSession(null);
      setStatusUnavailable(true);
      setError("Agent Pass status could not be verified. Please retry.");
    } finally {
      if (guard.isActive()) setIsLoading(false);
    }
  }

  /** A refresh must not cost the person their pass: use the key this device sealed, if it is this pass's. */
  async function resumeFromThisDevice(guard: SessionRequestGuard, active: PersistedAgentPass) {
    if (sessionRef.current?.pass.ruleId === active.ruleId) return;
    try {
      const key = await loadAgentKey(active.smartAccount, active);
      if (!key || !active.validUntilLedger || !active.createTransactionHash || !guard.isActive()) return;
      const response = await fetch("/api/stellar/config", { cache: "no-store" });
      if (!response.ok) return;
      const config: SmartAccountPublicConfig = await response.json();
      // Each payment carries its own one-use authorization; this is only where it is sent.
      const resumedKit = createBrowserSmartAccountKit({ ...config, relayerUrl: "/api/stellar/relayer/payment" });
      if ((await restoreSmartAccount(resumedKit))?.contractId !== active.smartAccount) return;
      const resumed = resumeAgentPass({
        kit: resumedKit, secret: key.secret, ed25519VerifierAddress: config.ed25519VerifierAddress,
        pass: {
          smartAccount: active.smartAccount, ruleId: active.ruleId, agentAddress: active.agentAddress,
          spendingLimit: active.spendingLimit, spendingLimitAtomic: active.spendingLimitAtomic,
          validUntilLedger: active.validUntilLedger, createTransactionHash: active.createTransactionHash,
        },
      });
      if (resumed && guard.isActive()) setAgentSpendSession({ kit: resumedKit, pass: resumed, tokenContract: config.usdcContract });
    } catch { /* the pass stays visible and can be ended */ }
  }

  async function loadFunds(guard: SessionRequestGuard | null, address: string) {
    if (!guard?.isActive()) return;
    try {
      const response = await (await captureOperationRequest(guard))("/api/balances", { cache: "no-store" });
      const found = response.ok ? parseVerifiedBalances(await response.json()).find((item) => item.address === address && item.status === "verified") : null;
      if (guard.isActive()) setFunds(found?.amount ?? null);
    } catch {
      if (guard.isActive()) setFunds(null);
    }
  }

  async function handleCreateAgentPass(e: React.FormEvent) {
    e.preventDefault();
    if (!kit || !smartAccountAddress) {
      setError("Please connect your passkey account to create an Agent Pass.");
      return;
    }
    const guard = sessionGuardRef.current;
    const accountAddress = smartAccountAddress;
    if (!guard?.isActive()) return;

    setIsSubmitting(true);
    setError(null);
    setSuccessNotice(null);

    try {
      const request = await captureOperationRequest(guard);
      const configRes = await fetch("/api/stellar/config", { cache: "no-store" });
      if (!configRes.ok) throw new Error("Could not load Stellar configuration.");
      const config: SmartAccountPublicConfig = await configRes.json();
      const authorizationRes = await request("/api/stellar/agent-passes/authorize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "create", smartAccount: accountAddress }),
      });
      const authorizationPayload: unknown = await authorizationRes.json();
      const authorization = authorizationRes.ok
        ? parseAgentPassAuthorization(authorizationPayload)
        : null;
      if (!authorization) throw new Error("Authenticated Agent Pass authorization is unavailable.");
      const authorizedKit = createBrowserSmartAccountKit({
        ...config,
        relayerUrl: authorization.relayerUrl,
      });
      const restored = await restoreSmartAccount(authorizedKit);
      if (restored?.contractId !== accountAddress) {
        throw new Error("The authenticated Agent Pass account does not match the restored passkey account.");
      }
      if (!guard.isActive()) return;

      // Convert hours to ledgers (~5 seconds per ledger on Stellar)
      // 1 hour = ~720 ledgers
      const durationLedgers = durationHours * 720;

      const created: ActiveAgentPass = await createStellarAgentPass({
        kit: authorizedKit,
        tokenContract: config.usdcContract,
        ed25519VerifierAddress: config.ed25519VerifierAddress,
        spendingLimitPolicyAddress: config.spendingLimitPolicyAddress,
        spendingLimit: spendingLimitInput,
        durationLedgers,
        onKey: (key) => saveAgentKey(accountAddress, key),
      });

      if (!guard.isActive()) return;
      onKitChange?.(authorizedKit);
      setAgentSpendSession({
        kit: authorizedKit,
        pass: created,
        tokenContract: config.usdcContract,
      });
      setSuccessNotice("Your pass is on Stellar and ready to use.");
      setShowCreateModal(false);
      await fetchPass(guard, accountAddress, request);
    } catch (err) {
      if (!guard.isActive()) return;
      setError(err instanceof Error ? explainAgentRefusal(err.message) : "The pass wasn’t created. Nothing moved.");
    } finally {
      if (guard.isActive()) setIsSubmitting(false);
    }
  }

  async function handleRevokeAgentPass() {
    if (!kit || !pass) return;
    const guard = sessionGuardRef.current;
    const accountAddress = smartAccountAddress;
    if (!accountAddress || !guard?.isActive() || pass.smartAccount !== accountAddress) return;
    setIsSubmitting(true);
    setError(null);
    setSuccessNotice(null);

    try {
      const request = await captureOperationRequest(guard);
      const configRes = await fetch("/api/stellar/config", { cache: "no-store" });
      if (!configRes.ok) throw new Error("Could not load Stellar configuration.");
      const config: SmartAccountPublicConfig = await configRes.json();
      const authorizationRes = await request("/api/stellar/agent-passes/authorize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "revoke",
          smartAccount: pass.smartAccount,
          contextRuleId: pass.ruleId,
        }),
      });
      const authorizationPayload: unknown = await authorizationRes.json();
      const authorization = authorizationRes.ok
        ? parseAgentPassAuthorization(authorizationPayload)
        : null;
      if (!authorization) throw new Error("Authenticated Agent Pass authorization is unavailable.");
      const authorizedKit = createBrowserSmartAccountKit({
        ...config,
        relayerUrl: authorization.relayerUrl,
      });
      const restored = await restoreSmartAccount(authorizedKit);
      if (restored?.contractId !== pass.smartAccount) {
        throw new Error("The authenticated Agent Pass account does not match the restored passkey account.");
      }
      if (!guard.isActive()) return;
      const result = await revokeStellarAgentPass({
        kit: authorizedKit,
        pass: { ruleId: pass.ruleId },
      });

      if (!guard.isActive()) return;
      onKitChange?.(authorizedKit);
      setAgentSpendSession(null);
      void forgetAgentKey(accountAddress);
      setSuccessNotice("The pass is ended. The agent can’t spend any more.");
      await fetchPass(guard, accountAddress, request);
    } catch (err) {
      if (!guard.isActive()) return;
      setError(err instanceof Error ? explainAgentRefusal(err.message) : "The pass wasn’t ended. It is still active.");
    } finally {
      if (guard.isActive()) setIsSubmitting(false);
    }
  }

  const view = agentPassStatusView(pass, isLoading, statusUnavailable);
  const progressPercent = pass
    ? Number((pass.spentAmountAtomic * 100n) / pass.spendingLimitAtomic)
    : 0;
  const remainingAmount = pass
    ? formatStellarAtomicAmount(pass.spendingLimitAtomic - pass.spentAmountAtomic)
    : "0";

  return (
    <div className="agent-pass-panel" role="region" aria-label="Agent Pass Management">
      {/* Header */}
      <div className="pass-panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Agent Pass</h2>
          <p className="panel-sub">
            Give an agent an allowance, not your wallet.
          </p>
        </div>

        {onClose && (
          <button type="button" className="close-panel-btn" onClick={onClose} aria-label="Close">
            <X className="close-icon" />
          </button>
        )}
      </div>

      {/* Notices */}
      {error && (
        <div className="pass-banner error">
          <AlertTriangle className="banner-icon" />
          <span>{error}</span>
        </div>
      )}

      {successNotice && (
        <div className="pass-banner success">
          <CheckCircle2 className="banner-icon" />
          <span>{successNotice}</span>
        </div>
      )}

      {smartAccountAddress && funds !== null && (
        <p className="pass-funds">It spends from your Stellar account, which has <strong>{displayAmount(funds)} USDC</strong>.
          {Number(funds) === 0 && " Add some in Chat first."}</p>
      )}

      {/* Pass Status Content */}
      {!smartAccountAddress ? (
        <div className="pass-empty-state">
          <Lock className="empty-icon" />
          <h3>Connect your passkey</h3>
          <p>Only your passkey can create or end a pass.</p>
          <button type="button" className="cta-button primary"
            onClick={() => window.dispatchEvent(new Event("telya:connect-passkey"))}>
            Connect passkey
          </button>
        </div>
      ) : view === "loading" ? (
        <div className="pass-loading-state">
          <Loader2 className="spinner" />
          <span>Loading Agent Pass status from Stellar Testnet...</span>
        </div>
      ) : view === "unavailable" ? (
        <div className="no-pass-card" role="status">
          <ShieldAlert className="shield-icon-lg" />
          <h3>Agent Pass status unavailable</h3>
          <p>Telya could not verify the current rule. Pass creation and spending are paused until status is restored.</p>
          <button
            type="button"
            className="cta-button primary create-pass-trigger-btn"
            onClick={() => { void fetchPass(); }}
            disabled={isLoading}
          >
            <RefreshCw className="btn-icon" />
            <span>Retry status verification</span>
          </button>
        </div>
      ) : view === "active" && pass ? (
        <div className="active-pass-card">
          {/* Card Top */}
          <div className="pass-face">
          <div className="active-pass-top">
            <div className="pass-badge active">
              <ShieldCheck className="badge-icon" />
              <span>Active</span>
            </div>
            {pass.validUntilLedger && pass.observedLedger ? <span className="rule-tag">{timeLeft(pass.validUntilLedger - pass.observedLedger)}</span> : null}
          </div>

          {/* Spending Progress Bar */}
          <div className="spending-metric-box">
            <div className="metric-labels">
              <span className="metric-label">Spent</span>
              <span className="metric-values">
                <strong>{pass.spentAmount}</strong> / {pass.spendingLimit} USDC
              </span>
            </div>
            <div className="allowance-progress-track">
              <div
                className="allowance-progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="metric-footer">
              <span>{progressPercent}% used</span>
              <span className="proof-text">{remainingAmount} USDC left</span>
            </div>
          </div>
          </div>

          {/* Parameters & Verification */}
          <details className="pass-proof"><summary>Proof on Stellar</summary><div className="pass-details-table">
            <div className="detail-row">
              <span className="detail-label">Agent key</span>
              <code className="monospace-sm">
                {pass.agentAddress.slice(0, 8)}...{pass.agentAddress.slice(-6)}
              </code>
            </div>

            <div className="detail-row">
              <span className="detail-label">Enforced by</span>
              <span className="detail-value">Spending limit contract</span>
            </div>

            {pass.validUntilLedger && (
              <div className="detail-row">
                <span className="detail-label">Ends at ledger</span>
                <span className="detail-value tabular">#{pass.validUntilLedger}</span>
              </div>
            )}

            {pass.createTransactionHash && (
              <div className="detail-row">
                <span className="detail-label">Created in</span>
                <a
                  href={getExplorerUrl("stellar", pass.createTransactionHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="explorer-link-pill"
                >
                  <code>
                    {pass.createTransactionHash.slice(0, 8)}...
                    {pass.createTransactionHash.slice(-6)}
                  </code>
                  <ArrowUpRight className="link-arrow" />
                </a>
              </div>
            )}
          </div></details>

          <ConnectStrip />
          {passKey && <AgentConnect passKey={passKey} />}
          <AgentPassSpendPanel
            session={agentSpendSession}
            remaining={remainingAmount}
            captureRequest={async () => {
              const guard = sessionGuardRef.current;
              if (!guard?.isActive()) throw new Error("Authenticated session changed.");
              return captureOperationRequest(guard);
            }}
            onStatusChanged={async () => { await fetchPass(); if (smartAccountAddress) await loadFunds(sessionGuardRef.current, smartAccountAddress); }}
          />

          {/* Action Row */}
          <div className="pass-card-actions">
            <button
              type="button"
              className="revoke-btn"
              onClick={() => setConfirmingEnd(true)}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="btn-icon spinner" />
                  <span>Ending it on Stellar…</span>
                </>
              ) : (
                <>
                  <Trash2 className="btn-icon" />
                  <span>End this pass</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : view === "expired" && pass ? (
        <div className="no-pass-card">
          <div className="no-pass-icon-box">
            <ShieldAlert className="shield-icon-lg" />
          </div>
          <h3>Agent Pass Expired</h3>
          <p>
            Rule #{pass.ruleId} expired at Stellar ledger #{pass.validUntilLedger}.
            The latest verified ledger was #{pass.observedLedger}, so this pass can no longer authorize payments.
          </p>
          <button
            type="button"
            className="cta-button primary create-pass-trigger-btn"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus className="btn-icon" />
            <span>Create New Agent Pass</span>
          </button>
        </div>
      ) : (
        /* No Active Pass State */
        <div className="no-pass-card">
          <div className="no-pass-icon-box">
            <Shield className="shield-icon-lg" />
          </div>
          <h3>No pass yet</h3>
          <p>Set a limit and an end date. Stellar refuses anything beyond.</p>

          <button
            type="button"
            className="cta-button primary create-pass-trigger-btn"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus className="btn-icon" />
            <span>Create Agent Pass</span>
          </button>
        </div>
      )}

      {confirmingEnd && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-label="End this pass?">
          <div className="create-pass-modal">
            <div className="modal-header"><h3>End this pass?</h3></div>
            <p>The agent can’t spend any more once Stellar confirms, in a few seconds. Your passkey approves it.</p>
            <div className="modal-actions">
              <button type="button" className="cancel-btn" autoFocus onClick={() => setConfirmingEnd(false)}>Keep it</button>
              <button type="button" className="cta-button primary" onClick={() => { setConfirmingEnd(false); void handleRevokeAgentPass(); }}>End pass</button>
            </div>
          </div>
        </div>
      )}

      {/* Create Modal Dialog */}
      {showCreateModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="create-pass-modal">
            <div className="modal-header">
              <h3>New Agent Pass</h3>
              <button
                type="button"
                className="close-modal-btn"
                onClick={() => setShowCreateModal(false)}
              >
                <X className="close-icon" />
              </button>
            </div>

            <form onSubmit={handleCreateAgentPass} className="create-pass-form">
              <div className="form-field">
                <label htmlFor="limitInput">How much may it spend?</label>
                <div className="input-with-affix">
                  <input
                    id="limitInput"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="1000.00"
                    value={spendingLimitInput}
                    onChange={(e) => setSpendingLimitInput(e.target.value)}
                    required
                  />
                  <span className="affix">USDC</span>
                </div>
                <div className="preset-buttons">
                  {["0.5", "1", "5", "20"].map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`preset-chip ${spendingLimitInput === val ? "active" : ""}`}
                      onClick={() => setSpendingLimitInput(val)}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="durationSelect">Until when?</label>
                <select
                  id="durationSelect"
                  value={durationHours}
                  onChange={(e) => setDurationHours(parseInt(e.target.value, 10))}
                  className="select-input"
                >
                  <option value={1}>1 hour</option>
                  <option value={24}>24 hours</option>
                  <option value={168}>7 days</option>
                </select>
              </div>

              <div className="security-guarantee-box">
                <ShieldCheck className="mini-shield" />
                <p>
                  Stellar itself refuses anything over <strong>{spendingLimitInput || "0"} USDC</strong> or after that time.
                </p>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={() => setShowCreateModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cta-button primary submit-create-btn"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="btn-icon spinner" />
                      <span>Waiting for your passkey…</span>
                    </>
                  ) : (
                    <span>Create with passkey</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
