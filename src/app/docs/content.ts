import { ANSWERS } from "./answers";
export type DocBlock =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "list"; readonly items: readonly string[] }
  | { readonly kind: "steps"; readonly items: readonly (readonly [title: string, detail: string])[] }
  | { readonly kind: "say"; readonly items: readonly string[] }
  | { readonly kind: "note"; readonly text: string }
  | { readonly kind: "table"; readonly head: readonly string[]; readonly rows: readonly (readonly string[])[] }
  | { readonly kind: "links"; readonly items: readonly (readonly [label: string, href: string])[] };
export type DocSection = { readonly title: string; readonly blocks: readonly DocBlock[] };
export type DocPage = {
  readonly slug: string;
  readonly group: "Start" | "Using Telya" | "Trust" | "For judges and builders";
  readonly title: string;
  readonly summary: string;
  readonly sections: readonly DocSection[];
};

const text = (value: string): DocBlock => ({ kind: "text", text: value });
const list = (...items: string[]): DocBlock => ({ kind: "list", items });
const say = (...items: string[]): DocBlock => ({ kind: "say", items });
const note = (value: string): DocBlock => ({ kind: "note", text: value });
const steps = (...items: (readonly [string, string])[]): DocBlock => ({ kind: "steps", items });
const TX = "https://stellar.expert/explorer/testnet/tx/";

export const DOCS: readonly DocPage[] = [
  {
    slug: "getting-started", group: "Start", title: "Getting started",
    summary: "Look around, create an account, get testnet USDC and make your first payment.",
    sections: [
      { title: "Look around", blocks: [text("Open the app and explore every screen without an account. Nothing you do as a guest can move money.")] },
      { title: "Create your account", blocks: [steps(
        ["Sign in or sign up", "One page for both. You stay signed in on that device until you sign out, or for about 30 days."],
        ["Choose a username", "This is how people pay you. It belongs only to you, in any capitalization."],
        ["Approve your passkey", "Use your fingerprint, face or PIN once. Telya sets up the rest."],
        ["Start", "Telya pays the Stellar network fee. There is no seed phrase to write down."],
      ), note("A passkey works only on the web address where you made it. An account created somewhere else cannot be opened here.")] },
      { title: "Get testnet USDC", blocks: [text("Open Receive, copy your address and request USDC on Stellar Testnet from Circle's faucet. Some faucets refuse addresses that start with C. If that happens, ask another Telya user to pay your username.")] },
      { title: "Make your first payment", blocks: [say("Send 0.1 USDC to @username"), text("Telya finds the person, checks your balance and shows a review card. Read it, then approve. Open Activity to follow it.")] },
    ],
  },
  {
    slug: "what-works", group: "Start", title: "What works today",
    summary: "An honest list of what is proven, built, closed and not available.",
    sections: [
      { title: "Status", blocks: [{ kind: "table", head: ["Capability", "Status"], rows: [
        ["Stellar to Stellar USDC", "Verified on Testnet"],
        ["Base to Stellar USDC, through Circle CCTP", "Verified on Testnet"],
        ["Agent Pass: limit, expiry and revocation", "Verified on Testnet"],
        ["Usernames, contacts and saved chats", "Built"],
        ["Chat and spoken conversation", "Built. Needs the AI service; payments can still be typed without it"],
        ["Base to Base USDC", "Proven live"], ["Base to Stellar, fast option", "Proven live, 27 seconds"],
        ["Stellar to Base USDC", "Closed for now"],
        ["MoneyGram cash in and out", "Not available. Partner access pending"],
      ] }, note("Everything runs on public test networks. No real money moves.")] },
      { title: "Why Stellar to Base is closed", blocks: [text("Circle decides the forwarding fee after the money has left Stellar. Telya promises the exact amount the recipient receives, so it will not open this route until it can keep that promise.")] },
    ],
  },
  {
    slug: "chat-and-voice", group: "Using Telya", title: "Chat and voice",
    summary: "Ask in your own words. Telya answers, remembers the chat and prepares payments.",
    sections: [
      { title: "Things to say", blocks: [say("Send 5 USDC to @alice", "Send 5 USDC to @alice from Base", "Check my balances", "Where is my money?", "What can you do?")] },
      { title: "Answering a question", blocks: [text("If a detail is missing, Telya asks. Answer with just that detail and it completes the same request.")] },
      { title: "Talking", blocks: [text("Press the orange button in the message box, allow the microphone and speak. When you pause, Telya answers aloud and listens again. If you ask for a payment, voice closes and the review card opens."), note("Saying yes never moves money. You always approve on screen."), text("Choose the voice, the speed and whether Telya speaks first in Settings.")] },
      { title: "Your chats", blocks: [text("Chats are saved to your account. They stay listed beside the chat, or behind the clock button on a phone, until you delete them, and Settings to export them all. A chat that made a payment is kept as part of that payment's record."), text("A payment that still waits for you stays on the Pay screen until you approve or cancel it. If your wallet already sent it, Telya finds that and will not ask again.")] },
      { title: "What the AI is allowed to do", blocks: [text("It reads what you asked and holds a conversation. Balances, addresses, stages and receipts come from verified records, and a reply that invents one is discarded.")] },
    ],
  },
  {
    slug: "send-and-receive", group: "Using Telya", title: "Send and receive",
    summary: "Pay a username or address, and share your own.",
    sections: [
      { title: "Send", blocks: [steps(
        ["Ask", "Say who and how much, or choose Send."],
        ["Check", "The review shows the amount, the person, the address, the route and every fee."],
        ["Approve", "Use your passkey for Stellar, or your wallet for Base."],
        ["Follow", "The card updates by itself while the payment settles."],
      )] },
      { title: "What Telya refuses", blocks: [list("An amount it cannot read exactly, including negative or partial numbers", "More than one recipient at a time", "Conflicting networks", "More than your balance and fees allow", "A username with no verified wallet")] },
      { title: "Receive", blocks: [text("Share your username, or copy your Stellar address from Receive. Send only test USDC on Stellar Testnet to it.")] },
    ],
  },
  {
    slug: "base-to-stellar", group: "Using Telya", title: "Base to Stellar",
    summary: "Bring USDC from Base Sepolia with Circle CCTP.",
    sections: [
      { title: "Before you start", blocks: [list("Link a Base wallet. If your sign-in already has one, this happens by itself", "Hold test USDC and a little ETH on Base Sepolia", "Let Circle move the exact amount when the chat asks")] },
      { title: "What happens", blocks: [steps(
        ["Approved", "Your wallet signs the exact payment."], ["Left Base", "The USDC is burned and confirmed."],
        ["Attested", "Circle confirms the burn. About a minute if you chose Fast, or about 20 minutes if you chose Free."], ["Arriving", "Telya submits the matching amount on Stellar."],
        ["Delivered", "The recipient and exact amount are verified."],
      ), note("Leaving Base is not delivery. Telya shows a payment as delivered only after the last step.")] },
    ],
  },
  {
    slug: "agent-pass", group: "Using Telya", title: "Agent Pass",
    summary: "Give an agent an allowance, not your wallet.",
    sections: [
      { title: "What it is", blocks: [text("A rule inside your Stellar smart account. It lets one agent key spend USDC up to a total limit, until an end date. The network refuses anything beyond it.")] },
      { title: "Use it", blocks: [steps(
        ["Create", "Choose a limit and an end date, and approve with your passkey."], ["Spend", "Review a payment in the pass and run it. The agent signs, not you."],
        ["Test the limit", "Try to spend more than what is left. It must be refused."], ["Revoke", "One passkey approval ends it. Your account is unaffected."],
      ), note("The agent's key is kept only in the open tab. Refreshing the page discards it, and you can create a new pass.")] },
    ],
  },
  {
    slug: "safety", group: "Trust", title: "Safety",
    summary: "What Telya can and cannot do, even if the AI is wrong.",
    sections: [
      { title: "The AI cannot", blocks: [list("Sign or approve a payment", "Choose an address, a route or a fee", "Read or hold a key", "Mark a payment as complete", "State a balance or status that did not come from your records")] },
      { title: "Every payment must", blocks: [list("Match the exact words you saved: one amount, one person, every network you named", "Go only to a verified wallet or the address you typed", "Be approved by you, once, for that exact payment", "Survive refreshes and retries without being sent twice", "Prove finality, recipient and amount before it is called delivered")] },
      { title: "Your keys", blocks: [text("Your passkey stays on your device. Telya's sponsor pays Stellar network fees but cannot move your USDC.")] },
      { title: "Limits you should know", blocks: [list("This is a Testnet product and has not had an independent security audit", "Account recovery across devices is not built yet", "Deleting chats does not delete payment records or anything on a public blockchain")] },
    ],
  },
  {
    slug: "faq", group: "Trust", title: "Questions",
    summary: "Short answers to common questions.",
    sections: [
      { title: "Why does it open straight into the app?", blocks: [text("You are still signed in on this browser. The public page is always at telya.vercel.app and the app is at /app. Sign out in Settings to end the session.")] },
      { title: "Why is my balance unavailable?", blocks: [text("Telya could not read it from the network. It never shows zero in place of an unknown balance. Check Settings for service status.")] },
      { title: "Why can't I open my old account?", blocks: [text("Its passkey was made on another web address or device. Passkeys cannot move between addresses.")] },
      { title: "Can I pay without the AI?", blocks: [text("Yes. Typed requests such as Send 1 USDC to @alice are read by ordinary code when the AI is unavailable.")] },
      ...ANSWERS.map(([title, answer]) => ({ title, blocks: [text(answer)] })),
    ],
  },
  {
    slug: "links", group: "Using Telya", title: "Pay by link",
    summary: "Pay someone who has no Telya account, or ask to be paid.",
    sections: [
      { title: "How it works", blocks: [steps(["Say who and how much", "If nobody has that name, Telya offers a link."], ["Approve", "Your passkey sends the money to a fresh Stellar account made for this link."], ["Share it", "WhatsApp, email or anywhere."], ["They claim it", "Into a new Telya account, Freighter, or any Stellar address."])] },
      { title: "Pay an email address", blocks: [list("Say: Send 5 USDC to ada@example.com", "Approve, then press Email. Your own mail app opens with the message ready", "Telya never sees the link, so it doesn't send the email itself")] },
      { title: "Ask to be paid", blocks: [list("Say: Request 5 USDC, or: Split 30 between 3", "Telya makes a QR code and a link that hold only public details", "They can pay from Telya, Freighter or the demo wallet, and approve it themselves")] },
      { title: "Good to know", blocks: [list("The key is in the part of the link after #, which browsers never send to any server", "Anyone holding the link can take the money, so send it to one person", "You can take it back until it is claimed, from the device that made it", "Clearing this browser's data removes your copy of the link")] },
    ],
  },
  {
    slug: "mcp", group: "Using Telya", title: "Connect an AI agent (MCP)",
    summary: "Pay from Claude, ChatGPT, Cursor or any app that speaks the Model Context Protocol.",
    sections: [
      { title: "Use it with no key", blocks: [steps(["Open telya.vercel.app/connect", "Cursor and VS Code add it in one click. For Claude, press Add: if its window opens empty or not at all, choose Plugins, Add, Add custom connector, and paste the address. Others take one command."], ["Ask", "For example: pay @webghost 1 USDC with Telya."], ["Approve", "Your AI shows a card, a link and a QR code. Press it and Telya opens on that payment, ready for your passkey or wallet."]), note("Nothing moves until you approve. Stellar to Stellar, Base to Stellar and Base to Base all work this way. It opens Telya to approve because a passkey only works on the site where it was made. That is what stops a chat, a fake page or a bad agent from using it. To skip approving each time, use an Agent Pass.")] },
      { title: "Let it pay alone", blocks: [steps(["Make an Agent Pass", "Choose an amount and an end time. Your passkey approves it."], ["Press Let an AI agent pay alone", "Copy the server address and the pass key."], ["Add it to your agent", "Server: https://telya.vercel.app/api/mcp. Header: Authorization: Bearer, then the key."], ["Ask it", "For example: check my Telya allowance, then pay @webghost 0.1."])] },
      { title: "What the agent can do", blocks: [list("telya_about, telya_find: no key needed", "telya_prepare: prepare any payment for you to approve. No key needed", "telya_pass: what is left and when it ends", "telya_find: check that a person exists", "telya_pay: pay inside the pass, once for each request_id", "telya_pay_link: pay someone without Telya into a claim link", "telya_request: ask to be paid, or split a bill. No key needed", "telya_payments: what it has paid, with proof")] },
      { title: "What it can’t do", blocks: [list("Spend over the pass, or after its end: your smart account on Stellar refuses", "See or use the rest of your wallet", "Make, change or end a pass", "Pay from Base by itself. It can only prepare that for the owner"), note("The pass key travels with each request and is used in memory. Telya does not store or log it. Whoever holds it can spend what is left on that pass, so end the pass if it leaks.")] },
    ],
  },
  {
    slug: "roadmap", group: "Trust", title: "Roadmap",
    summary: "What is done, what comes next, and what must be true before Mainnet.",
    sections: [
      { title: "Done", blocks: [list("Passkey smart accounts with sponsored fees", "Stellar to Stellar, Base to Stellar (fast and free) and Base to Base USDC", "Agent Pass: limit, end time, refusal and ending, enforced on Stellar", "Usernames, chat, voice, receipts and activity", "A demo wallet, payment links and an MCP server for AI agents")] },
      { title: "Next: the first three months", blocks: [list("An exact rule for Stellar to Base, then opening it", "Cash in and out through a licensed Stellar partner, using SEP-24 and SEP-45", "Payment requests and recurring payments", "Passkey recovery across devices", "Better Nigerian Pidgin, then Hausa, Igbo, Yoruba and Twi", "Base payments without buying gas")] },
      { title: "After that: agents and teams", blocks: [list("Agent Pass for teams, with approvals and statements", "Payouts to many people at once", "A developer API for Agent Pass")] },
      { title: "Before Mainnet", blocks: [list("An independent security review", "Production providers and monitoring, with alerts and a pause", "Risk limits for each account and each day", "Legal and licensing advice for each country"), note("These are plans. Telya runs on test networks today, and no date is promised.")] },
    ],
  },
  {
    slug: "judge-walkthrough", group: "For judges and builders", title: "Judge walkthrough",
    summary: "Five minutes through the product, with proof for each claim.",
    sections: [
      { title: "Watch it first", blocks: [{ kind: "links", items: [["Demo film, under three minutes", "https://youtu.be/3VpPL_NQNsc"], ["Pitch deck", "https://telya.vercel.app/telya-pitch.pdf"]] }] },
      { title: "Without an account", blocks: [steps(
        ["Open the app in a private window", "A real testnet wallet opens with 20 test USDC. No sign-in."], ["Pay", "Type: Send 1 USDC to @kola. Approve, then view the receipt and its proof."], ["Pay by link", "Type: Send 2 USDC to ada@example.com. Then take it back."], ["Split a bill", "Type: Split 30 between 3."], ["Agent Pass", "Create the pass, pay 0.5, then 1.5. Stellar refuses the second."], ["Open the evidence below", "Each link is a public explorer."],
      )] },
      { title: "From your AI app", blocks: [steps(["Open telya.vercel.app/connect", "Add Telya to Claude, ChatGPT, Cursor, VS Code or Codex. There is no key."], ["Ask", "Pay @webghost 0.1 USDC with Telya."], ["Open the link it gives you", "Pay from your account, or from the demo wallet."])] },
      { title: "With an account", blocks: [steps(
        ["Create an account", "Sign in, pick a username, approve your passkey."], ["Talk to it", "Press the orange button and ask what it can do."],
        ["Fund it", "Use Add money to get test USDC."], ["Pay", "Say: Send 0.1 USDC to a username. Check the card and approve."],
        ["Follow it", "Open Activity, read the receipt, then refresh. It is still there."], ["Agent Pass", "Create 1 USDC, spend 0.1, try 0.95, see it refused, then revoke."],
      )] },
      { title: "Proof on-chain", blocks: [{ kind: "links", items: [
        ["Passkey payment with a sponsored fee", `${TX}fc7e4e519b289903daacda57a45aa63ef2b630e17586e376e34ad40472389f7f`],
        ["Base to Stellar: burn on Base", "https://sepolia.basescan.org/tx/0xe0c0780dfeaa155eb083b67021bfd738c8cc409c0968c0fa5047b4d3613c065e"],
        ["Base to Stellar: delivery on Stellar", `${TX}521d913b98b63b1bcae1bf381050cec39670f4d85dc945b1141c61a09a9946a4`],
        ["Fast Base to Stellar, 3 USDC in 27 seconds: burn on Base", "https://sepolia.basescan.org/tx/0x0fd891d40a7f263f0218c4afd429530c2c0b0e0a19e20579c0dac9bae5422318"],
        ["Fast Base to Stellar: delivery on Stellar", `${TX}21868c82f04306d8e71a653f9641ad8b669ed421c7796ad4b2a5fb0cbe5978dd`],
        ["Base to Base", "https://sepolia.basescan.org/tx/0x7a8a03cc053369feca69932f754a66860fa47de04d06d246f4aee6bf008a3903"],
        ["Username payment approved by passkey, live app", `${TX}87fdc166fc14ff6b11552d703857b479f962298ced074f86b234bf6f89fb5de2`],
        ["Agent Pass of 0.5 created, live app", `${TX}f8740cc5f2054a2d81174da329f7e024d9ac4ab3777b146e5b5d9cb0cfe964bc`],
        ["Agent paid 0.1 by itself, live app", `${TX}532bdda00f51baa8590c2e6f2cbd8e5c8d3a808ef31875a6e7772f2b3e3aa837`],
        ["Agent Pass created", `${TX}bb683c78b369e43b2cbb91696cf13eecea086a5fb3d0efd14db3386718524f13`],
        ["Agent spends within the limit", `${TX}4aa9de4971dc8f300b3a4e326daabeeba74a987c9cc3b6969e137eae4b92ed84`],
        ["Agent Pass revoked", `${TX}82039abc17fbb334551fb218b6e050ba7abc9637f96e8605f4a66671409ea58c`],
        ["Owner still in control", `${TX}249d59b88bdc9ef57d7a99491dfbb78382abe46a087d9265cb9f0b3b23825e28`],
      ] }, note("Refused payments have no transaction, by design. Those marked live app were made on the deployed app on December 1; the others came from acceptance runs of earlier builds.")] },
    ],
  },
  {
    slug: "architecture", group: "For judges and builders", title: "How it is built",
    summary: "The path from a sentence to a verified receipt.",
    sections: [
      { title: "One path for text and voice", blocks: [steps(
        ["Read", "A language model drafts an intent. Ordinary code re-reads your exact words and has the final say."],
        ["Resolve", "The server finds the person, wallet, route, balance and fees."],
        ["Review", "A payment record is saved and shown to you."], ["Approve", "Your passkey or wallet signs that exact payment, using a one-use handoff."],
        ["Execute", "Stellar, Base or Circle CCTP."], ["Verify", "Finality, recipient and amount are checked before the receipt."],
      )] },
      { title: "Built with", blocks: [{ kind: "table", head: ["Part", "Technology"], rows: [
        ["Accounts", "Stellar Smart Account Kit, passkeys, Privy sign-in"], ["Money", "USDC on Stellar and Base, Circle CCTP Standard"],
        ["App and API", "Next.js, React and TypeScript on Vercel"], ["Records", "Neon Postgres, with durable payment events"],
        ["Language and speech", "Groq for language and transcription; your browser for spoken replies"],
      ] }] },
      { title: "Read the code", blocks: [{ kind: "links", items: [["Source on GitHub", "https://github.com/Alike001/telya"]] }] },
    ],
  },
];

export const DOC_GROUPS = ["Start", "Using Telya", "Trust", "For judges and builders"] as const;
export const anchor = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function searchDocs(query: string): readonly DocPage[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return DOCS;
  return DOCS.filter((page) => {
    const all = JSON.stringify(page).toLowerCase();
    return words.every((word) => all.includes(word));
  });
}
