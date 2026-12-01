export const MCP_URL = "https://telya.vercel.app/api/mcp";
const encode = encodeURIComponent;

/** Public address only. A pass key never goes in any of these links. */
export const AI_APPS: readonly { readonly id: string; readonly name: string; readonly how: string; readonly add?: string; readonly steps?: readonly string[]; readonly command?: string }[] = [
  { id: "claude", name: "Claude", how: "Opens Claude’s connector window and copies the address. Works on the free plan.", steps: ["In Claude, open Plugins, then Add, then Add custom connector.", "Name: Telya. Address: paste it, it’s already copied.", "Press Continue, then ask: pay @webghost 1 USDC with Telya."], add: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Telya&connectorUrl=${encode(MCP_URL)}` },
  { id: "chatgpt", name: "ChatGPT", how: "Settings, Apps, turn on developer mode, Create. Paste the address and choose no sign-in.", steps: ["Open Settings, then Apps.", "Turn on developer mode, then Create.", "Name: Telya. Paste the address. Authentication: none."] },
  { id: "cursor", name: "Cursor", how: "One click.", add: `cursor://anysphere.cursor-deeplink/mcp/install?name=telya&config=${encode(btoa(JSON.stringify({ url: MCP_URL })))}` },
  { id: "vscode", name: "VS Code", how: "One click, for Copilot Chat.", add: `https://vscode.dev/redirect/mcp/install?name=telya&config=${encode(JSON.stringify({ type: "http", url: MCP_URL }))}` },
  { id: "claude-code", name: "Claude Code", how: "One command.", command: `claude mcp add --transport http --scope user telya ${MCP_URL}` },
  { id: "codex", name: "Codex", how: "One command.", command: `codex mcp add telya --url ${MCP_URL}` },
  { id: "gemini", name: "Gemini CLI", how: "One command.", command: `gemini mcp add --transport http telya ${MCP_URL}` },
  { id: "other", name: "Anything else", how: "Add a remote MCP server (Streamable HTTP) and paste the address." },
];
