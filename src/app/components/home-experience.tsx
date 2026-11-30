"use client";

import { usePrivy } from "@privy-io/react-auth";

import { LandingPage } from "./landing-page";
import { Workspace } from "./workspace";

export function HomeExperience() {
  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) return <LandingPage signIn={null} />;
  return <AuthenticatedExperience />;
}

function AuthenticatedExperience() {
  const { ready, authenticated, login, logout } = usePrivy();
  if (ready && authenticated) return <Workspace onSignOut={logout} />;
  return <LandingPage signIn={() => { if (ready) login(); }} />;
}
