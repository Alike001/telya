"use client";

import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";
import { Workspace } from "./workspace";

export function AppExperience() {
  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) {
    return (
      <main className="lost"><h1>Sign-in is unavailable</h1><p>Telya can’t verify who you are, so no payment can be made here.</p>
        <Link className="button" href="/">Back to Telya</Link></main>
    );
  }
  return <SignedApp />;
}

function SignedApp() {
  const { logout } = usePrivy();
  return <Workspace onSignOut={logout} />;
}
