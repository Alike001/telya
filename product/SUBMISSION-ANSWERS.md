# Submission form answers

Deadline: Tuesday, December 1, 2026, 11:59 PM WAT. One submission per team. Personal details are filled in by the team and are not stored here.

**Project name:** Telya

**One sentence:** Telya lets anyone send USDC by simply saying who to pay, using passkey smart accounts on Stellar, and lets them give AI agents a spending limit that the network itself enforces.

**New or existing:** New project, built during the buildathon

**What did you build?**
A working conversational payments app on Stellar Testnet. People type or speak a request; Telya resolves the username, shows the exact amount, fee and route, waits for a passkey approval and follows the payment to a verified receipt. We built passkey smart accounts with Stellar Smart Account Kit, one touch to create and no seed phrase; sponsored network fees through a relayer that pays only for validated calls; direct USDC on Stellar; Base to Stellar through Circle CCTP, with a choice of a fast or free transfer (three live transfers took 27, 31 and 48 seconds from approval to verified delivery); direct USDC on Base; and Agent Pass, a USDC allowance with an end date enforced by an on-chain spending policy and revocable by the owner. AI only reads and talks: deterministic code chooses recipients, routes and amounts, and only the person can approve. Payments are marked delivered only after finality, recipient and exact amount are verified.

**Deployed:** Testnet

**Contract ID or account address:** CB3E3OGOZK5SM44SDJWR7G2CY5EPWHQIMJMGCKWN7OJY5WKPR26QULQ2 (a Telya passkey smart account created through the live app)

**Pitch deck:** https://telya.vercel.app/telya-pitch.pdf

**GitHub:** https://github.com/Alike001/telya

**Link to the project:** https://telya.vercel.app

**Anything else?**
Judges can look around without an account, and the judge walkthrough is at https://telya.vercel.app/docs/judge-walkthrough. Every proof on the site opens a public transaction. Stellar to Base is closed on purpose because the arriving amount cannot yet be promised exactly. Everything runs on test networks with no real money.
