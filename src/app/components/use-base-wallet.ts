"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConnectWallet, usePrivy, useWallets } from "@privy-io/react-auth";

import { authenticatedFetch } from "../authenticated-fetch";

/**
 * The wallet Telya's sign-in made for this person comes first. Otherwise choose
 * only when there is nothing to choose between.
 */
export function soleLinkedWallet<T extends { readonly linked: boolean; readonly walletClientType?: string }>(wallets: readonly T[]): T | null {
  const linked = wallets.filter((wallet) => wallet.linked);
  const own = linked.filter((wallet) => wallet.walletClientType === "privy");
  if (own.length === 1) return own[0]!;
  return linked.length === 1 ? linked[0]! : null;
}

/**
 * Link a Base wallet without a detour. A wallet the identity provider already
 * verified is linked silently; otherwise one button connects, proves and links.
 * The server re-reads ownership from the provider every time.
 */
export function useBaseWallet(accountLoaded: boolean, existing: string | null, onLinked: (address: string) => void) {
  const { authenticated, getAccessToken } = usePrivy();
  const { ready, wallets } = useWallets();
  const { connectWallet } = useConnectWallet();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const wanted = useRef(false);
  const tried = useRef(new Set<string>());
  const onLinkedRef = useRef(onLinked);
  onLinkedRef.current = onLinked;

  const bind = useCallback(async (address: string) => {
    const response = await authenticatedFetch("/api/wallets/base/bind", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address }),
    }, getAccessToken);
    const payload = await response.json() as { verified?: unknown; address?: unknown };
    if (!response.ok || payload.verified !== true || typeof payload.address !== "string" ||
        payload.address.toLowerCase() !== address.toLowerCase()) throw new Error("bind");
    onLinkedRef.current(payload.address);
  }, [getAccessToken]);

  useEffect(() => {
    if (!authenticated || !ready || !accountLoaded || existing) return;
    const quiet = soleLinkedWallet(wallets);
    const target = quiet ?? (wanted.current ? wallets[0] : undefined);
    if (!target || tried.current.has(target.address)) return;
    tried.current.add(target.address);
    const asked = wanted.current;
    wanted.current = false;
    setBusy(true);
    void (async () => {
      try {
        if (!target.linked) await target.loginOrLink();
        await bind(target.address);
        setProblem("");
      } catch {
        tried.current.delete(target.address);
        if (asked) setProblem("That wallet wasn’t linked. Approve the request in your wallet, then try again.");
        else tried.current.add(target.address);
      } finally {
        setBusy(false);
      }
    })();
  }, [accountLoaded, authenticated, bind, existing, ready, wallets]);

  const link = useCallback(() => {
    setProblem("");
    tried.current.clear();
    const only = soleLinkedWallet(wallets) ?? (wallets.length === 1 ? wallets[0] : undefined);
    if (!only) {
      wanted.current = true;
      connectWallet();
      return;
    }
    setBusy(true);
    void (async () => {
      try {
        if (!only.linked) await only.loginOrLink();
        await bind(only.address);
      } catch {
        setProblem("That wallet wasn’t linked. Approve the request in your wallet, then try again.");
      } finally {
        setBusy(false);
      }
    })();
  }, [bind, connectWallet, wallets]);

  return { busy, problem, link };
}
