# Telya

**Just tell Telya who to pay.**

[Open Telya](https://telya.vercel.app) · [On-chain proof](#check-it-on-chain) · [Try it](#try-it-in-five-minutes) · [Docs](https://telya.vercel.app/docs)

![Telya's landing page: just tell Telya who to pay](docs/assets/telya-landing.png)

Telya is a conversational USDC wallet on Stellar. You type or say who to pay and how much. Telya finds the
person, works out the route, shows every fee, and tracks the money until the right recipient has the right amount.
It also lets you give an AI agent an allowance instead of your wallet.

> Built by Team Bravo for the Stellar Buildathon 2026. Everything runs on public **test networks**. No real money moves.

## The problem

Paying someone in digital dollars still means knowing their network, choosing a bridge, holding the right gas token and
hoping it arrived. Letting software pay for you is worse: it usually means handing over the whole wallet.

## What Telya does

- **It talks back.** Ask by text or voice. Telya answers, saves the chat, and prepares payments. Saying "yes" never moves money.
- **You say it, code decides.** The AI only reads your request. Ordinary code resolves the person, the route, the
  balance and the fee, and refuses anything ambiguous. The AI cannot sign or choose an address.
- **Passkey instead of a seed phrase.** Your Stellar smart account is controlled by your fingerprint, face or device
  PIN. Telya sponsors the network fee.
- **"Where is my money right now?"** Every payment shows its real stage. It is *complete* only after finality, the
  recipient and the exact amount have all been verified.
- **Agent Pass.** A spending limit and an end date enforced by your Stellar smart account. Overspending is refused by
  the network, and one passkey approval revokes it.

## Why Stellar

Smart accounts make passkey ownership and Agent Pass possible in one account. Sponsored fees mean a newcomer needs no XLM.
Native USDC and Circle CCTP let money arrive from Base without wrapped tokens.

## Check it on-chain

Real Testnet transactions made with Telya:

| What happened | Evidence |
| --- | --- |
| Passkey payment, 0.1 USDC, fee sponsored | [Transaction](https://stellar.expert/explorer/testnet/tx/fc7e4e519b289903daacda57a45aa63ef2b630e17586e376e34ad40472389f7f) |
| Base to Stellar, fast, 3 USDC | [Base burn](https://sepolia.basescan.org/tx/0x0fd891d40a7f263f0218c4afd429530c2c0b0e0a19e20579c0dac9bae5422318) · [Stellar delivery](https://stellar.expert/explorer/testnet/tx/21868c82f04306d8e71a653f9641ad8b669ed421c7796ad4b2a5fb0cbe5978dd) |
| Base to Stellar through Circle CCTP, 0.1 USDC | [Base burn](https://sepolia.basescan.org/tx/0xe0c0780dfeaa155eb083b67021bfd738c8cc409c0968c0fa5047b4d3613c065e) · [Stellar delivery](https://stellar.expert/explorer/testnet/tx/521d913b98b63b1bcae1bf381050cec39670f4d85dc945b1141c61a09a9946a4) |
| Agent Pass created, spent, revoked; owner still in control | [Create](https://stellar.expert/explorer/testnet/tx/bb683c78b369e43b2cbb91696cf13eecea086a5fb3d0efd14db3386718524f13) · [Spend](https://stellar.expert/explorer/testnet/tx/4aa9de4971dc8f300b3a4e326daabeeba74a987c9cc3b6969e137eae4b92ed84) · [Revoke](https://stellar.expert/explorer/testnet/tx/82039abc17fbb334551fb218b6e050ba7abc9637f96e8605f4a66671409ea58c) · [Owner pays](https://stellar.expert/explorer/testnet/tx/249d59b88bdc9ef57d7a99491dfbb78382abe46a087d9265cb9f0b3b23825e28) |

Rejected overspending and spending after revocation have no transaction, by design. See the
[evidence manifest](product/EVIDENCE-MANIFEST.md).

## Try it in five minutes

1. Open [telya.vercel.app/app](https://telya.vercel.app/app) in a browser that supports passkeys. You can look around first.
2. Sign in, pick a username and approve the passkey prompts.
3. Choose **Receive** and fund the address with Stellar Testnet USDC. Some faucets do not accept smart account
   addresses beginning with `C`; another Telya user can pay your username instead.
4. Say or type `Send 0.1 USDC to @username`. Check the review, then approve.
5. Open **Activity** to follow it and read the receipt. Refresh: it is still there.
6. Open **Agent Pass**, create a 1 USDC pass, spend 0.1, then try 0.95. It must be refused. Revoke it. The agent's key
   stays sealed on the device that made the pass, so a refresh does not lose it.

Without an account: check [system health](https://telya.vercel.app/api/health) and open the transactions above.

## What works today

| Capability | Status |
| --- | --- |
| Passkey smart account, sponsored fees, usernames, contacts | Built |
| Stellar to Stellar USDC | Verified on Testnet |
| Base to Stellar USDC (Circle CCTP) | Verified on Testnet |
| Agent Pass: limit, expiry, revocation | Verified on Testnet |
| Chat replies, saved chats and spoken conversation | Built. Payments can still be typed if the AI is unavailable |
| Base to Base USDC | Proven live on Base Sepolia |
| Base to Stellar, fast option | Proven live: 3 USDC in 27 seconds |
| Stellar to Base USDC | Closed: Circle sets the fee after the burn, so an exact payout cannot be promised yet |
| MoneyGram cash in and out | Not available: partner access pending |

Evidence above came from acceptance runs. The current deployment has not yet completed an independent signed run;
the [tracker](product/EXECUTION-TRACKER.md) records what is and is not proven.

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
| Money | Stellar and Base USDC, Circle CCTP Standard |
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

Freelancers, remote workers and small businesses who earn or hold USDC and should not need to learn bridges to use it.

## Next

An exact or minimum-received rule for Stellar to Base, account recovery across devices, cash in and out through a licensed
partner, an independent security review, then Mainnet.

[MIT License](LICENSE)
