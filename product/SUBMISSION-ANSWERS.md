# Submission form answers

Deadline: Tuesday, December 1, 2026, 11:59 PM WAT. One submission per team. Personal details are filled in by the team and are not stored here.

| Field | Answer |
| --- | --- |
| Email, Name, WhatsApp | Filled in by the submitter |
| Country | Nigeria |
| Team name | Bravo (use exactly the name the team applied with) |
| Team members (name + email) | Hammed Ali Oyeleye, Prudent, W3BGHOST. Add each email |
| Project name | Telya |
| New or existing | New project, built during the buildathon |
| Deployed | Testnet |
| Contract ID or account | CB3E3OGOZK5SM44SDJWR7G2CY5EPWHQIMJMGCKWN7OJY5WKPR26QULQ2 |
| Demo video | https://youtu.be/3VpPL_NQNsc |
| Pitch deck | https://telya.vercel.app/telya-pitch.pdf |
| GitHub | https://github.com/Alike001/telya |
| Link to the project | https://telya.vercel.app |
| Who will pitch | Filled in by the team |
| Can attend (Nigeria: Saturday, December 5, Lagos) | Filled in by the team |

## Describe your project in one sentence

Telya lets anyone send digital dollars on Stellar by simply saying who to pay and approving with a passkey, and lets them give AI agents an allowance that Stellar itself enforces.

## What did you build during the buildathon?

A working payments app on Stellar Testnet, live at telya.vercel.app.

1. Passkey smart accounts using Stellar Smart Account Kit: no seed phrase, and Telya covers the Stellar network fee.
2. Payments by typing or speaking. Telya finds the person by username, shows the exact amount, fee and route, and nothing moves until the person approves.
3. Three working routes: Stellar to Stellar, Base to Stellar through Circle CCTP (fast or free), and Base to Base. Three live fast transfers took 27, 31 and 48 seconds from approval to verified delivery.
4. Agent Pass: a USDC allowance with an end time, enforced by an on-chain spending policy in the owner's smart account. In our live test an agent paid 0.1 USDC without the owner's passkey, then asked for 0.45 with 0.40 left, and Stellar refused.
5. An MCP server. Anyone adds Telya to Claude, ChatGPT or Cursor with no key (https://telya.vercel.app/connect), asks it to pay someone, and approves with their own passkey. With an Agent Pass the AI pays alone, inside a limit Stellar enforces.
6. A demo wallet that needs no sign-in: a real testnet account opened in the browser and funded on Stellar's own exchange.
7. Payment links for people without Telya: they claim the money into a new account, Freighter or any Stellar address, and the sender can take it back until they do.
8. Pay an email address, ask to be paid with a QR code, or split a bill, in one sentence.
9. A demo Agent Pass anyone can try without signing in: a real smart account that refuses an overspend on Stellar.
10. A payment is called delivered only after finality, the recipient and the exact amount are verified. Every receipt links to public proof.

AI only reads and talks. Deterministic code chooses the recipient, route and amount, and only the person can approve.

## Anything else we should know?

Please try it at https://telya.vercel.app/app with no sign-in: the demo wallet makes real testnet payments. The judge walkthrough with every transaction is at https://telya.vercel.app/docs/judge-walkthrough. The film's app screens are our real interface replaying real testnet payments, and say so on screen. Honest limits: Stellar to Base is closed because the arriving amount cannot yet be promised exactly, and cash in and out is planned, not built. Everything runs on test networks with no real money.
