"use client";

import { useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import type { SmartAccountKit } from "smart-account-kit";

import {
  createBrowserSmartAccountKit,
  restoreSmartAccount,
  type ConnectedSmartAccount,
  type SmartAccountPublicConfig,
} from "../../stellar/smart-account";
import { AgentPassPanel } from "./agent-pass-panel";
import { ContactsDirectory } from "./contacts-directory";
import { JudgeTestnetDrawer } from "./judge-testnet-drawer";
import { MoneyGramRampModal } from "./moneygram-ramp-modal";
import { authenticatedFetch } from "../authenticated-fetch";
import { prefillPayment } from "./prefill-payment";
import type { WorkspaceView } from "./use-hash-view";
import { verifyRestoredAccountOwnership } from "../restored-account-ownership";

export function AccountToolsPanel({ view }: { readonly view: WorkspaceView }) {
  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) {
    return <AccountToolsContent view={view} account={null} kit={null} onKitChange={() => undefined} />;
  }
  return <AuthenticatedAccountToolsPanel view={view} />;
}

function AuthenticatedAccountToolsPanel({ view }: { readonly view: WorkspaceView }) {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [account, setAccount] = useState<ConnectedSmartAccount | null>(null);
  const [kit, setKit] = useState<SmartAccountKit | null>(null);

  useEffect(() => {
    if (!ready || !authenticated) {
      setKit(null);
      setAccount(null);
      return;
    }
    setKit(null);
    setAccount(null);
    let active = true;
    async function restore() {
      try {
        const response = await fetch("/api/stellar/config", { cache: "no-store" });
        if (!response.ok) return;
        const config = await response.json() as SmartAccountPublicConfig;
        const kit = createBrowserSmartAccountKit(config);
        const restored = await restoreSmartAccount(kit);
        const owned = restored && await verifyRestoredAccountOwnership(
          restored,
          (input, init) => authenticatedFetch(input, init, getAccessToken),
        );
        if (active) {
          setKit(owned ? kit : null);
          setAccount(owned ? restored : null);
        }
      } catch {
        if (active) {
          setKit(null);
          setAccount(null);
        }
      }
    }
    const again = () => { void restore(); };
    void restore();
    window.addEventListener("telya:passkey-connected", again);
    return () => {
      active = false;
      window.removeEventListener("telya:passkey-connected", again);
    };
  }, [authenticated, getAccessToken, ready]);

  return <AccountToolsContent view={view} account={account} kit={kit} onKitChange={setKit} />;
}

function AccountToolsContent({
  view,
  account,
  kit,
  onKitChange,
}: {
  readonly view: WorkspaceView;
  readonly account: ConnectedSmartAccount | null;
  readonly kit: SmartAccountKit | null;
  readonly onKitChange: (kit: SmartAccountKit) => void;
}) {
  const [showRamp, setShowRamp] = useState(false);
  const [showJudge, setShowJudge] = useState(false);

  return (
    <>
      <section hidden={view !== "contacts"} aria-label="Contacts" className="page">
        <ContactsDirectory
          onSelectPayContact={(handle, network) => prefillPayment(
            `Send USDC to ${handle}${network ? `, receiving on ${network === "stellar" ? "Stellar" : "Base"}` : ""}`,
          )}
        />
      </section>
      <section hidden={view !== "agent-pass"} aria-label="Agent Pass" className="page">
        <AgentPassPanel
          smartAccountAddress={account?.contractId ?? null}
          {...(kit ? { kit } : {})}
          onKitChange={onKitChange}
        />
      </section>
      <div className="account-tools-actions">
        <button type="button" className="text-link" onClick={() => setShowRamp(true)}>
          MoneyGram (access pending)
        </button>
        <button type="button" className="text-link" onClick={() => setShowJudge(true)}>
          Testnet guide
        </button>
      </div>
      {showRamp && (
        <MoneyGramRampModal
          stellarAddress={account?.contractId ?? null}
          onClose={() => setShowRamp(false)}
        />
      )}
      <JudgeTestnetDrawer
        isOpen={showJudge}
        onClose={() => setShowJudge(false)}
        onQuickPrompt={(prompt) => prefillPayment(prompt)}
      />
    </>
  );
}
