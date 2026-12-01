import type { Metadata } from "next";
import { ClaimPage } from "./claim-page";

export const metadata: Metadata = { title: "Money for you: Telya", description: "Someone sent you test dollars with Telya.", robots: { index: false }, referrer: "no-referrer" };

export default function Page() {
  return <ClaimPage signInConfigured={Boolean(process.env.NEXT_PUBLIC_PRIVY_APP_ID)} />;
}
