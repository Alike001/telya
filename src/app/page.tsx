import { LandingPage } from "./components/landing-page";

export default function HomePage() {
  return <LandingPage signInConfigured={Boolean(process.env.NEXT_PUBLIC_PRIVY_APP_ID)} />;
}
