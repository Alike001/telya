import type { Metadata } from "next";
import { SignInPage } from "./sign-in-page";

export const metadata: Metadata = { title: "Sign in: Telya" };

export default function Page() {
  return <SignInPage />;
}
