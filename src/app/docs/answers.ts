/** One source for the plain answers on the landing page, in the docs and in the README. */
export const ANSWERS: readonly (readonly [question: string, answer: string])[] = [
  ["Is this real money?", "No. Telya runs on Stellar Testnet and Base Sepolia. The transactions are real and public, but the money has no value."],
  ["Do I have to save someone before I pay them?", "No. Any Telya username works straight away. After the first payment they appear on your home screen by themselves, and you can save them if you like."],
  ["Can I pay someone who isn’t on Telya?", "Yes. Telya makes a link you can send on WhatsApp or by email. They claim the money into a new account, Freighter, or any Stellar address, and you can take it back until they do. Anyone holding the link can claim it."],
  ["Is the demo wallet fake?", "No. It is a real Stellar testnet account made in your browser. Its test dollars come from Stellar’s own exchange and every payment is public. It lives only in this browser, so don’t keep anything there."],
  ["Can my own AI agent use Telya?", "Yes, through MCP. Open telya.vercel.app/connect and add it in one click, with no key. Your AI prepares payments and you approve them. To let it pay alone, make an Agent Pass: Stellar refuses anything over the limit."],
  ["Why doesn’t Telya send the email itself?", "The link is the money. If our server emailed it, our server would hold it. Your own mail app opens with the message ready, so only you and the person see it."],
  ["Can I sign in with Freighter?", "Not yet. Freighter can add money, pay a request and claim a link. Signing in uses email or Google, then a passkey opens your Stellar smart account."],
  ["Why can’t I send from Stellar to Base?", "Circle’s delivery fee in that direction can change after you approve, so we can’t promise the exact amount that arrives. Until we can, it stays closed, even between your own accounts."],
  ["Why does Base to Base take 20 minutes?", "It doesn’t. The money is in their wallet in seconds, and Telya says “They have it”. Base then takes about 20 minutes to make it impossible to reverse, and only after that does Telya say “Delivered”."],
  ["Is there a fast option for Base?", "From Base to Stellar, yes: Circle’s fast transfer, usually under a minute, for a tiny fee. Base to Base doesn’t need one, because the money arrives in seconds."],
  ["What does “Allow up to 25 USDC” mean?", "When your money is on Base, Circle needs permission before it can carry it. You can permit this payment only, or up to 25 USDC in total so the next payments skip that popup. Permission moves nothing. You still approve every payment."],
  ["When an Agent Pass ends, do I get the rest back?", "It never left. The pass is a limit, not a transfer. If you allow 1 USDC and the agent spends 0.5, the other 0.5 was in your account all along. After the end time the agent simply can’t spend any more."],
  ["If I sign out, can my agent still spend?", "Not from that device. Signing out removes the agent’s key, so nobody using your computer can spend with it. Your pass stays on Stellar until it ends or you end it. To let an agent spend again, end it and make a new one."],
  ["Can the AI move my money?", "No. It reads what you say and it talks. Code finds the person and the route, you approve with your passkey, and the network moves the money."],
  ["What if I lose my phone?", "If your passkey is saved in Google Password Manager or iCloud Keychain, it is on your other devices. Recovery for a passkey that was kept on one device only is not built yet."],
  ["Can I send XLM or cash out to my bank?", "Not yet. Telya moves USDC only. Cash in and out through a licensed Stellar partner is planned, not built."],
];
