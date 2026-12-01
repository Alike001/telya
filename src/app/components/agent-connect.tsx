"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff, Plug } from "lucide-react";

const URL = "https://telya.vercel.app/api/mcp";

/** Give one AI agent this pass, and nothing else. The key is shown only when asked for. */
export function AgentConnect({ passKey }: { readonly passKey: string }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState("");
  const copy = (name: string, value: string) => { void navigator.clipboard.writeText(value).then(() => { setCopied(name); setTimeout(() => setCopied(""), 1_800); }).catch(() => undefined); };
  const config = JSON.stringify({ mcpServers: { telya: { type: "http", url: URL, headers: { Authorization: `Bearer ${passKey}` } } } }, null, 2);
  const masked = `${passKey.slice(0, 14)}••••••••`;
  if (!open) return <button type="button" className="button quiet wide connect-agent" onClick={() => setOpen(true)}><Plug aria-hidden="true" />Let an AI agent pay alone (MCP)</button>;
  const row = (name: string, label: string, value: string) => (
    <div className="connect-row"><span>{label}</span><code>{shown ? value : value.replaceAll(passKey, masked)}</code>
      <button type="button" onClick={() => copy(name, value)}>{copied === name ? <><Check aria-hidden="true" />Copied</> : <><Copy aria-hidden="true" />Copy</>}</button></div>
  );
  return (
    <section className="connect-agent" aria-label="Connect an AI agent">
      <header><strong>Let an AI agent pay alone</strong><button type="button" className="icon-button" aria-label={shown ? "Hide the key" : "Show the key"} onClick={() => setShown(!shown)}>{shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></header>
      <p>Any agent that speaks MCP can use this pass: check it, find people and pay. Stellar refuses anything over the limit.</p>
      {row("url", "Server", URL)}
      {row("key", "Pass key", passKey)}
      {row("cli", "Terminal", `claude mcp add --transport http telya ${URL} --header "Authorization: Bearer ${passKey}"`)}
      {row("json", "Config file", config)}
      <p className="card-note">Treat the key like cash: whoever has it can spend what is left on this pass, and nothing else. Ending the pass kills it.</p>
    </section>
  );
}
