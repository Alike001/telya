# Telya

**Say it. Touch. It's there.**

Send digital dollars on Stellar by saying who to pay, and give an AI agent an allowance instead of your wallet.

[Open Telya](https://telya.vercel.app) · [Watch the film](https://youtu.be/3VpPL_NQNsc) · [See it on-chain](#see-it-on-chain) · [How to test](#how-to-test-it) · [Straight answers](#straight-answers) · [Pitch deck](https://telya.vercel.app/telya-pitch.pdf) · [Docs](https://telya.vercel.app/docs)

[![Watch Telya in under three minutes](docs/assets/telya-landing.jpg)](https://youtu.be/3VpPL_NQNsc)

> Built by Team Bravo in Nigeria for the Stellar Buildathon 2026. Everything runs on public **test networks**. No real money moves.

## The problem

Ada owes Kola 25 dollars. It should take a minute. Instead she needs his 56-character address, the right network, the
right coin, gas in another token, and twelve secret words she must never lose. She presses send, and then: silence.

Letting software pay is worse. An AI agent gets the whole wallet, or nothing.

## What Telya does

| | |
| --- | --- |
| **Say it** | Type or speak: `Send 5 USDC to @kola`. Simple typed Nigerian Pidgin works too: `Abeg send 5 dollars give Kola`. |
| **See it first** | Telya finds the person, the route and the fee, and shows one card. It asks when anything is unclear. It never guesses. |
| **Touch** | Your passkey approves: fingerprint, face or PIN. No seed phrase. Telya covers the Stellar network fee. |
| **It's there** | "Delivered" means checked: the right person, the exact amount, final on the network. Every receipt links to public proof. |

![The balance card, people, money in and out, and recent payments](docs/assets/telya-home.jpg)

| Delivered, after every check | Base to Stellar: choose fast or free |
| --- | --- |
| ![A delivered payment](docs/assets/telya-delivered.jpg) | ![Choosing the speed](docs/assets/telya-fast.jpg) |

### Try it with no sign-in

Open [the demo wallet](https://telya.vercel.app/app). It is a real Stellar testnet account made in your browser: friendbot
opens it, Stellar's own exchange supplies 20 test USDC, and every payment has public proof. No server key is involved.

All four tabs work in the demo. You can even open a real Agent Pass and watch Stellar refuse an overspend.

### Ask to be paid, or split the bill

Say *Request 5 USDC* or *Split 30 between 3*. Telya makes a QR code and link, payable from Telya, Freighter or the demo.

### Pay people who aren't here yet

Nobody called @abu? Telya makes a payment link. They open it and claim the money into a new Telya account, Freighter, or
any Stellar address. You can take it back until they do. The key is in the part of the link browsers never send to a server.

### Agent Pass: an allowance, not your wallet

Give an AI agent a fixed amount and an end date. It pays by itself inside that limit. The limit lives in your Stellar
smart account, so going over it is refused by the network, not by our server. End it whenever you like.

![The agent asked for 0.45 with 0.4 left, and Stellar said no](docs/assets/telya-agent-refused.jpg)

**Use it in your AI app, with no key.** Telya is an MCP server. [Add it here](https://telya.vercel.app/connect) to Claude, ChatGPT, Cursor or VS Code, or run one command, then ask: *"Pay @webghost 1 USDC with Telya."* Your AI shows a card, a link and a QR code, and you approve with your own passkey or wallet.

```bash
claude mcp add --transport http telya https://telya.vercel.app/api/mcp
```

**Or let it pay alone.** Make a pass, press *Let an AI agent pay alone*, and give your agent the key:

```bash
claude mcp add --transport http telya https://telya.vercel.app/api/mcp --header "Authorization: Bearer <your pass key>"
```

It can check its allowance, find people, pay, pay by link, ask to be paid, and prepare a Base payment for you to approve. The limit is checked by the owner's smart account on
Stellar, so it holds even against a misbehaving agent or our own server. [How to connect](https://telya.vercel.app/docs/mcp)

<sub>The app screens above are Telya's real interface replaying real testnet payments listed below. Names and photos on the landing page are illustrations.</sub>

## What works today

![Stellar to Stellar, Base to Stellar and Base to Base work. Stellar to Base: not yet](docs/assets/telya-routes.jpg)

| Capability | Status |
| --- | --- |
| Stellar to Stellar USDC | Proven live between users. Seconds, fee covered |
| Base to Stellar USDC, fast | Proven live: 27, 31 and 48 seconds from approval to verified delivery |
| Base to Stellar USDC, free | Proven live. About 20 minutes |
| Base to Base USDC | Proven live. In their wallet in seconds, permanent in about 20 minutes |
| Agent Pass: create, pay, refuse over limit, end | Proven live |
| Passkey account, sponsored fees, usernames | Proven live |
| Demo wallet with no sign-in | Built. Run end to end on Testnet |
| Payment links: pay, claim, take back | Built. Demo wallet to claim run end to end on Testnet; paying one from a passkey account not yet proven live |
| MCP in AI apps, no key | Live. On December 1 a person asked Codex to pay 1 USDC, approved it with their passkey and it was delivered; the card also ran inside Claude |
| MCP paying alone from an Agent Pass | Built. Signing and refusal proven on Testnet with a separate smart account; a live agent on the deployed app not yet recorded |
| Chat, voice, saved chats, receipts as pictures | Built. Payments can still be typed if the AI is unavailable |
| Stellar to Base USDC | **Not yet.** Circle's delivery fee can change after approval, so an exact payout cannot be promised |
| Cash in and out, other tokens | **Not yet** |

## See it on-chain

Made with the deployed app on December 1, 2026. Open any of them.

| What happened | Amount | Proof |
| --- | --- | --- |
| Pay a username, approved by passkey, fee covered | 1 USDC | [Stellar](https://stellar.expert/explorer/testnet/tx/77fe275b5e2f5ef9ed7f122d9b9e9c22c6dc091dd1068a9de202ecf89bd0d55b) |
| Pay another user by username | 2 USDC | [Stellar](https://stellar.expert/explorer/testnet/tx/375a2243b658c23d2925662c4cb4e7987e88e545dae82579cefbfbca0d291886) |
| That user pays back from their own Telya account | 1 USDC | [Stellar](https://stellar.expert/explorer/testnet/tx/5394332c29978edf9695245bd015e360bfc35fa993739d3ba94c47c14a7f6ff9) |
| Base to Stellar, fast: 27 seconds from approval | 3 USDC | [Base](https://sepolia.basescan.org/tx/0x0fd891d40a7f263f0218c4afd429530c2c0b0e0a19e20579c0dac9bae5422318) · [Stellar](https://stellar.expert/explorer/testnet/tx/21868c82f04306d8e71a653f9641ad8b669ed421c7796ad4b2a5fb0cbe5978dd) |
| Base to Stellar, fast: 31 seconds, to another user | 1 USDC | [Base](https://sepolia.basescan.org/tx/0x9afe6f01ddcb2ee776307b94af1ceaa1f9ba5c99a25b8d686c75806bae256f74) · [Stellar](https://stellar.expert/explorer/testnet/tx/9c21e17ac7591adc67f5350e453b9151a0bccfaaf923f793dcd416072bb098d6) |
| Base to Stellar, fast: 48 seconds | 2 USDC | [Base](https://sepolia.basescan.org/tx/0xa6e665399f83662224341f22fecd3679b0b6de105536df6a05815a70695202c4) · [Stellar](https://stellar.expert/explorer/testnet/tx/cdd2b1117e537999b089f644748693e9baed500a3277ac350b5dd09da3ebb1a6) |
| Base to Base, to another user, verified after finality | 1 USDC | [Base](https://sepolia.basescan.org/tx/0x0aafc9c6550a70e7e17db389efd81dc3c84e7dc9e876f3ad1eefdc6d3052b06c) |
| Agent Pass of 0.5 USDC created |  | [Stellar](https://stellar.expert/explorer/testnet/tx/f8740cc5f2054a2d81174da329f7e024d9ac4ab3777b146e5b5d9cb0cfe964bc) |
| The agent pays by itself, without the owner's passkey | 0.1 USDC | [Stellar](https://stellar.expert/explorer/testnet/tx/532bdda00f51baa8590c2e6f2cbd8e5c8d3a808ef31875a6e7772f2b3e3aa837) |
| The agent asks for 0.45 with 0.4 left | Refused | No transaction: Stellar refused it |

Earlier acceptance runs are in the [evidence manifest](product/EVIDENCE-MANIFEST.md).

## How to test it

### 1. No account (two minutes)

1. Open [telya.vercel.app/app](https://telya.vercel.app/app) in a private window. A real testnet wallet opens with 20 test USDC.
2. Type `Send 1 USDC to @kola`, press **Approve**, then **View receipt**. The proof link opens Stellar's explorer.
3. Type `Send 2 USDC to ada@example.com`. Telya makes a payment link. Press **Take it back**.
4. Type `Split 30 between 3` to get a QR code and link.
5. Open **Agent Pass**, press **Create the pass**, then **Pay 0.5** and **Pay 1.5**. Stellar refuses the second.

### 2. From your AI app (two minutes)

1. Open [telya.vercel.app/connect](https://telya.vercel.app/connect) and add Telya to Claude, ChatGPT, Cursor, VS Code or Codex. There is no key.
2. Ask: `Pay @webghost 0.1 USDC with Telya`.
3. Open the link or card it gives you. Pay from your account, or from the demo wallet if you have none.

### 3. With your own account (five minutes)

1. Press **Sign in** in a browser that supports passkeys, pick a username and approve the passkey prompt.
2. Get testnet USDC. Either a Telya user pays your username, or: add a Base wallet, ask [Circle's faucet](https://faucet.circle.com/)
   for USDC on Base Sepolia (you also need a little Base Sepolia ETH), then say `Move 5 USDC from Base to Stellar`.
3. Say or type `Send 0.1 USDC from Stellar to @webghost`. Check the card, then approve.
4. Open **Activity**: follow it, read the receipt, share it. Refresh: it is still there.
5. Open **Agent Pass**: create 0.5, pay 0.1, try 0.45. Stellar refuses. End it.

### 4. Without opening the app

Open the [transactions above](#see-it-on-chain), or check [system health](https://telya.vercel.app/api/health).

## Straight answers

**Is this real money?** No. Telya runs on Stellar Testnet and Base Sepolia. The transactions are real and public, but the money has no value.

**Do I have to save someone before I pay them?** No. Any Telya username works straight away. After the first payment they appear on your home screen by themselves, and you can save them if you like.

**Why can’t I send from Stellar to Base?** Circle’s delivery fee in that direction can change after you approve, so we can’t promise the exact amount that arrives. Until we can, it stays closed, even between your own accounts.

**Why does Base to Base take 20 minutes?** It doesn’t. The money is in their wallet in seconds, and Telya says “They have it”. Base then takes about 20 minutes to make it impossible to reverse, and only after that does Telya say “Delivered”.

**Is there a fast option for Base?** From Base to Stellar, yes: Circle’s fast transfer, usually under a minute, for a tiny fee. Base to Base doesn’t need one, because the money arrives in seconds.

**What does “Allow up to 25 USDC” mean?** When your money is on Base, Circle needs permission before it can carry it. You can permit this payment only, or up to 25 USDC in total so the next payments skip that popup. Permission moves nothing. You still approve every payment.

**When an Agent Pass ends, do I get the rest back?** It never left. The pass is a limit, not a transfer. If you allow 1 USDC and the agent spends 0.5, the other 0.5 was in your account all along. After the end time the agent simply can’t spend any more.

**If I sign out, can my agent still spend?** Not from that device. Signing out removes the agent’s key, so nobody using your computer can spend with it. Your pass stays on Stellar until it ends or you end it. To let an agent spend again, end it and make a new one.

**Can the AI move my money?** No. It reads what you say and it talks. Code finds the person and the route, you approve with your passkey, and the network moves the money.

**What if I lose my phone?** If your passkey is saved in Google Password Manager or iCloud Keychain, it is on your other devices. Recovery for a passkey that was kept on one device only is not built yet.

**Can I send XLM or cash out to my bank?** Not yet. Telya moves USDC only. Cash in and out through a licensed Stellar partner is planned, not built.

## Why Stellar

Smart accounts make passkey ownership and on-chain agent limits possible in one account. Sponsored fees mean a newcomer
needs no XLM. Finality in seconds lets "delivered" be honest. Native USDC and Circle CCTP bring money from Base without
wrapped tokens.

## How it works

```mermaid
flowchart LR
    U[You: text or voice] --> P[Read the request<br/>AI proposes, code checks the words]
    P --> R[Resolve person, route,<br/>balance and fees]
    R --> V[Review card]
    V --> A[You approve<br/>passkey or wallet]
    A --> X[Stellar, Base or CCTP]
    X --> F[Verify finality,<br/>recipient and amount]
    F --> D[(Payment record<br/>and receipt)]
    AP[Agent Pass limit<br/>enforced on Stellar] --> X
```

| Layer | Built with |
| --- | --- |
| App and API | Next.js, React, TypeScript on Vercel |
| Accounts | Stellar Smart Account Kit with passkeys; Privy sign-in |
| Money | Stellar and Base USDC, Circle CCTP, standard and fast |
| Records | Neon Postgres with durable, idempotent payment events |
| Language and speech | Groq for parsing, replies and transcription, with a deterministic parser when it is unavailable; browser speech for spoken replies |

**Safety rules in code:** one amount, or it asks again. A network you name is never dropped. Every irreversible step is
idempotent. One-use authorization handoffs. A source burn alone is never shown as delivered. Secrets stay on the server.

## Run it locally

Node.js 22+ and pnpm 11.

```bash
pnpm install
pnpm env:check -- --flow=onboarding
pnpm db:migrate
pnpm dev
```

Copy variable names from `.env.example`. Passkeys are tied to a web address, so accounts made on `localhost` do not open
on the live site. Checks: `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm secrets:check`.

More: [development notes](docs/DEVELOPMENT.md) · [architecture](product/ARCHITECTURE.md) ·
[decisions](product/DECISIONS.md) · [independent testing](product/INDEPENDENT-TESTING.md)

## Who it is for

Freelancers, remote workers and small businesses in Nigeria, Ghana and beyond who earn or hold digital dollars and should
not need to learn bridges, gas and addresses to use them.

## Next

An exact rule for Stellar to Base, cash in and out through a licensed Stellar partner (SEP-24 and SEP-45),
sending payment emails for you, recurring payments, account recovery across devices, an independent security review, then Mainnet. See the
[roadmap](https://telya.vercel.app/docs/roadmap).

How it could earn: a small margin on fast transfers, a subscription for Agent Pass and team payouts, and a share of
partner cash in and out fees. These are plans, not revenue.

[MIT License](LICENSE)
