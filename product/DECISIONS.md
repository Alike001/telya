# Telya Decision Log

## D-001 — Stellar remains the financial core
Privy/auth infrastructure may simplify onboarding and Base access, but Stellar owns the main smart-account, passkey, fee-sponsorship, Agent Pass, Stellar USDC, and Stellar-side settlement experience.

## D-002 — One consumer product, not a crypto dashboard
Users interact through conversational and financial concepts rather than Soroban/CCTP/RPC jargon.

## D-003 — Bidirectional cross-chain is P0
Required routes:
- Base -> Stellar
- Stellar -> Base

Same-chain routes are also P0.

## D-004 — Circle CCTP Standard for Buildathon
Use native USDC cross-chain movement. Do not add broad bridge aggregation in P0.

## D-005 — Exact recipient amount for crypto-to-crypto
The requested transfer amount should be the intended recipient amount. Network/provider costs are displayed separately. Fiat-ramp cash output follows provider quote/fees.

## D-006 — Deterministic routing
AI extracts intent. Deterministic code resolves recipient/network/route and asks for clarification when ambiguous.

## D-007 — Visible finality
The consumer sees real payment movement and elapsed time. No fake countdown or fake success.

## D-008 — Destination verification defines completion
A cross-chain source burn is not completion. Destination finality, recipient, and amount must be verified.

## D-009 — Agent Pass scope
P0 Agent Pass controls direct Stellar USDC only. Autonomous cross-chain agent spending is roadmap.

## D-010 — Unique usernames
Usernames are case-insensitive, globally unique application identifiers that resolve to verified wallet records.

## D-011 — Testnet should be production-shaped
Build on Stellar Testnet and Base Sepolia with configuration boundaries that make Mainnet migration a provider/network change rather than a product rewrite.

## D-012 — Neutral deployment identity
Use a neutral free project URL such as `telya.vercel.app` if available rather than a personal domain.

## D-013 — Deployment architecture
Initial target:
- Vercel full-stack app/server routes
- Neon Postgres
- server-only secrets

Move to dedicated workers/services only if the implementation actually requires them.

## D-014 — Build Week timing
Team Bravo voluntarily begins substantive Telya implementation on **November 25, 2026**. Before then, only preparation/setup work is planned.

## D-015 — Target-user interviews are optional pre-build
Five target-user interviews are not required before Build Week. User feedback may be collected later if practical, but it is not a blocker for implementation.

## D-016 — Smart wallet terminology
Use the exact term **Stellar Smart Account Kit** for Telya's passkey smart-wallet architecture. Do not conflate it with separate Stellar agent tooling.

## D-017 — Final submission date
Hammed confirmed the final submission date as **November 30, 2026**.

The exact cutoff time and timezone still need to be recorded from organizer guidance before Issue #22 is closed. Required artifacts, judging criteria, public-link requirements, and any mandatory demo/video format remain governed by the confirmed organizer instructions and must not be guessed.

## D-018 — Stellar to Base closed for the submission
On November 30, 2026 Hammed approved disabling new Stellar → Base payments for the submission. Circle settles the forwarding fee at attestation, so the exact payout required by D-005 cannot be promised. Reading and reconciling existing payments is unaffected. P0 otherwise stands; reopening requires `FEATURE_STELLAR_TO_BASE=enabled` and an accepted fee model.

## D-019 — Conversational replies and saved chats
On November 30, 2026 Hammed asked for Telya to converse back by text and voice and to save chats. The AI may write general conversational text. Balances, recipients, stages and receipts are still answered only from verified records; a reply that states such a fact is discarded. Voice uses the same path as text, closes when a review is ready, and a spoken or typed "yes" never approves. Reopening a chat never restores an approve button. Chats that produced a payment are kept with its record.

## D-020 — One Stellar destination per username
A person may have proved more than one Stellar account, for example on localhost and on the live address. A username now resolves to the most recently proved wallet on each network, and the app spends only from the account this device's passkey controls.

## D-021 — A waiting payment can be approved again, only after proof
On November 30, 2026 Hammed reported that leaving the chat lost the approve button. A payment still waiting is now pinned on the home screen. This replaces the part of D-019 that never restored an approve button. An approved Base payment without a recorded hash may be approved again only if the server proves on-chain that nothing left the wallet: no pending nonce and no unrecorded transfer of that exact amount since approval, within two hours. A transfer found this way is verified instead of sent again. Anything unclear or unreadable is refused. "Let's pay" shows the card and never approves it.

## D-022 — Lower-friction access and visual identity
One page signs people in or up. A Base wallet the identity provider already proved is linked silently when it is the only one; Circle permission and passkey connection happen in the conversation. The interface uses one idea, a line with stops, to answer "Where is my money right now?".

## D-023 — Submission deadline
On November 30, 2026 Hammed reported that the submission form is open and the deadline is December 1, 2026 at 11:59 PM. The timezone and required fields still need to be recorded from the form. This replaces the date in D-017.

## D-024 — One passkey approval at signup
On November 30, 2026 Hammed asked for every avoidable step to be removed. Deploying a smart account through a person's one-use, sign-in-bound authorization now links it to them on the server. The address is derived from the signed deployment itself, never from the browser, and an address that belongs to someone else is never moved. The separate ownership prompt remains as the fallback. Approving a payment also opens the passkey if this device has no session, so there is no separate connect step. The passkey session lasts 30 days, like sign-in.

## D-025 — Visual direction
The wayfinding identity in D-022 was rejected by the product owner. Telya now follows the restraint of widely trusted payment products: one accent, quiet type, generous space, and the request box as the first action on both the public page and the app. Saved chats never expire and stay in view.

## D-026 — Relayed Base wallets and honest waiting
On November 30, 2026 a live Base payment showed that a MetaMask smart account submits through MetaMask's relay, so the transaction submitter is not the wallet. Telya accepts that only when the known Delegation Manager was called, exactly one redemption was recorded, and it names the payment's own wallet and that submitter. The exact USDC sender, recipient and amount and block finality are still required. Nothing is judged failed before its block is final.

Base blocks are no longer two seconds apart, so the check that prevents a second payment now finds its range by block time, its window is 30 minutes, and a relayed wallet waits three minutes because its nonce proves nothing.

A mined, exact, not yet final Base transfer is described as in the recipient's wallet, never as delivered. Finality on Base Sepolia was measured at about 20 minutes; Stellar takes seconds. Circle Fast Transfer would shorten Base to Stellar but changes the approved CCTP Standard rail, so it is not used.

## D-027 — Received before permanent
A Base payment mined with the exact sender, recipient and amount is recorded as arrived and shown as "They have it", with a receipt headed "Received, becoming permanent". It is never called delivered or completed before finality. This gives a person an answer in seconds without weakening AGENTS.md.

Circle Fast Transfer from Base to Stellar was measured on December 1, 2026 from public Base Sepolia messages. The executed fee varied (1.3, 1.0 and 0 basis points at comparable limits), so the exact delivered amount cannot be promised in advance under D-005. It stays off until the owner accepts an "at least this amount" model. Stellar to Base remains closed under D-018: Circle's forwarding quote moved between reads, and Circle attests Stellar burns at the standard threshold.

## D-028 — The person chooses fast or free from Base to Stellar
On December 1, 2026 Hammed asked for both a fast and a free option instead of one imposed on everyone. This corrects the measurement in D-027. In a larger sample of public Base Sepolia messages, every transfer to a destination Circle quotes, without Circle forwarding and with a nonzero cap, was charged exactly the published rate rounded down (25 of 25), including two to Stellar. The differing samples were unquoted destinations, zero caps or forwarding fees.

Fast uses Circle CCTP's own Fast Transfer on the same contracts and rail. The server quotes the exact fee and burns the reviewed amount plus that fee, so the recipient's amount stays exact. The fee cap has one millionth of a USDC of room. Circle's attestation is the source evidence for a fast transfer because Circle carries the reorganisation risk; Stellar recipient, amount and finality are verified as before. If Circle charges less, the exact larger delivery is recorded before settlement, and it can never be recorded as less. Free remains the default until a fast payment is proven live.

A wallet's explicit refusal (EIP-1193 4001) removes the three-minute wait of D-026. The search for a matching transfer still runs. "Move 2 USDC to Stellar" resolves only to an address this person proved and shows the full wording.

## D-029 — Agent key on the device, one request one payment, and received money
On December 1, 2026 Hammed's live test found three faults. The pass form did not name its own account, so an owner of two funded accounts was asked which to use; it now does. A refresh destroyed the agent key and made the pass useless; the key is now sealed in this browser's storage under a key that cannot be exported, tied to one account and pass, and removed when the pass ends or the person signs out. A script running on the page could still use it while the page is open, as it could before, and Stellar still enforces the limit and end date. Fast and Free reviews of one sentence were separate payments, and both could be approved; the server now refuses the second unless it proves the first never left.

Circle's permission covers either speed, and the person may instead choose a bounded permission of 25 USDC so later Base payments need one wallet prompt. It is never unlimited and goes only to Circle's TokenMessenger. Fast is now preselected because it is proven live; the person can switch to Free before approving. A person is shown payments others made to their verified wallets, with the sender's username, only once completed and verified.

## D-030 — Agent reviews are the agent's, speech is matched exactly, and the look
On December 1, 2026 Hammed found that a payment Stellar refused to the agent waited for the owner and could be approved with the passkey. A review prepared for an Agent Pass is never offered to the owner for approval. Speech is transcribed with the saved usernames as hints. A spoken name becomes a username only when the same letters were said and one saved person matches; a near match is offered as a sentence to press and never used by itself. A reply that promises to show a payment card is discarded. Totals in and out count only verified payments and exclude moves between a person's own accounts. Hammed asked for the illustration captions to be removed and for humour: one line in the footer states that the stories are made up and that Stellar to Base is unavailable. The visual identity is one flat palette of green, tangerine and white, without gradients.

## D-031 — Who paid, which network, and what works
On December 1, 2026 Hammed asked how the chat chooses a network and for Stellar to Base to be clearly marked. A network is never guessed: when both could pay, the question states the verified balance, time and cost of each. Stellar to Base is not offered as an answer. A payment is called the agent's only when the relayer did not record the owner as its signer. Signing out removes the agent key, and Settings says so before. Balances can be hidden from the balance card.

## D-032 — Remembered people, plain permissions and receipts as pictures
On December 1, 2026 Hammed asked whether a person must be saved before being paid. They need not be: a username works at once, and people actually paid, or who paid, appear from verified records until saved. "Steller" and "Stella" are read as Stellar outside usernames, and "on Stellar to X on Stellar" names both sides; two different networks are still refused. Receipts are drawn as a picture on the device from facts already verified. Plain answers about limits are kept in one file used by the landing page and docs, and repeated in the README.

## D-033 — A demo that works, links, cards and MCP
On December 1, 2026 a senior developer reviewed Telya for Hammed, who approved acting on all of it and adding MCP. Guests get a disposable Testnet account in the browser, opened by friendbot and funded on Stellar's exchange. It makes real payments, shares no server key, and is labelled a demo. A public endpoint returns the Stellar address of an active username, rate limited, because a username exists to be paid.

Missing details are asked for with cards. Someone who is not on Telya is paid by link: a fresh account whose key travels only in the URL fragment. Whoever holds the link can claim it, and the interface says so. The sender's browser keeps a copy so it can be taken back; clearing that browser loses it. Friendbot opens these accounts on Testnet; Mainnet needs sponsored reserves.

This widens D-029: the owner may copy an Agent Pass key to connect an agent over MCP. The key is sent with each request, used in memory and neither stored nor logged by Telya's code. It must match an active recorded pass, and the smart account enforces the limit and end. A request_id cannot pay twice. Verified on Testnet on December 1 with a separate smart account: 0.1 paid, 0.45 refused by the contract with 0.4 left, 0.4 paid.

Sign-in leads with the Stellar passkey account. The EVM option remains for people who signed up with it. Freighter can fund a Telya account and receive a link.

## D-034 — A complete demo, payment requests and more MCP
Hammed asked on December 1, 2026 for guided onboarding, a demo that does everything without signing in, saved people, an assistant that answers open questions, email, exciting Stellar features and a wider MCP. All four tabs now work for a visitor. The demo Agent Pass deploys a real smart account owned by a key in that browser; on Testnet 0.5 was paid and 1.5 refused by the contract. Assets and routes are unchanged.

Payment requests and bill splits are links holding public details only. Opening one fills in a draft; it never sends. Paying an email address makes a claim link and opens the person's own mail app. Telya does not send it, because the link is the money. Visitors' open questions go to the same constrained model, with no account or tools, limited per server instance to 8 a minute per visitor and 40 overall.

MCP gains telya_pay_link, telya_request and telya_prepare. A link's key is derived from the pass key and request_id, so it can be recovered and is not stored; unlike browser links it passes through the server response and the agent. telya_prepare only makes a link the owner reviews. An agent still cannot pay from Base: that needs the owner's wallet.

Freighter sign-in stays out of P0. Usernames belong to a verified login identity, so it needs a server-checked wallet signature bridged to that login, and account recovery. The account it opened would still be a passkey smart account.

## D-035 — MCP needs no key, and the person approves
On December 1, 2026 Hammed asked for MCP that anyone can connect easily and that pays beyond an agent allowance. The MCP endpoint now works with no key for telya_about, telya_find, telya_prepare and telya_request. telya_prepare never signs or sends: it returns a link, a QR code and, where the app supports MCP Apps, a card. The person opens Telya, reviews the same server-prepared payment as always and approves with their passkey or wallet, so Base routes work too. Networks the person did not name are left out, never guessed. Keyless calls are limited per server instance to 30 a minute per address and reveal only whether a username can be paid, as D-033 already allows. An Agent Pass key is needed only to pay without asking; it never goes in a web link, so the one-click buttons carry only the public address.

The demo wallet can be refilled on Stellar's exchange to 20, started again for the next person, and has receipts for what it sent. Received payments have receipts too.

A payment page opens the app on the review card after the person presses Pay, instead of leaving the words in the box. That press only asks for a review; the server prepares it and the passkey or wallet still approves. A link cannot do it by itself: the flag is set by the press and used once.
