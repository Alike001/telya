import type { Metadata } from "next";
import { PayPage } from "./pay-page";

export const metadata: Metadata = { title: "Pay with Telya", robots: { index: false } };

export default function Page() {
  return <PayPage signInConfigured={Boolean(process.env.NEXT_PUBLIC_PRIVY_APP_ID)} />;
}
