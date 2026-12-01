"use client";

import { useEffect, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { Plus } from "lucide-react";

import { authenticatedFetch } from "../authenticated-fetch";
import { prefillPayment } from "./prefill-payment";

/** The people this person saved. Tapping one starts the sentence; it never sends. */
export function PayPeople() {
  const { ready, authenticated, getAccessToken } = usePrivy();
  const [names, setNames] = useState<readonly string[]>([]);
  useEffect(() => {
    let active = true;
    setNames([]);
    if (!ready || !authenticated) return;
    void (async () => {
      const response = await authenticatedFetch("/api/contacts", { cache: "no-store" }, getAccessToken);
      const list = response.ok ? (await response.json() as { contacts?: unknown }).contacts : null;
      if (active && Array.isArray(list)) setNames([...new Set(list.flatMap((item: { username?: unknown }) => typeof item?.username === "string" ? [item.username] : []))].slice(0, 5));
    })().catch(() => undefined);
    return () => { active = false; };
  }, [authenticated, getAccessToken, ready]);
  return (
    <div className="pay-people">
      {names.map((name) => (
        <button key={name} type="button" onClick={() => prefillPayment(`Send 1 USDC to @${name}`)}>
          <span className="avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>{name}</button>))}
      <button type="button" onClick={() => prefillPayment("Send 1 USDC to @")}>
        <span className="avatar new" aria-hidden="true"><Plus /></span>{names.length ? "New" : "Pay someone"}</button>
    </div>
  );
}
