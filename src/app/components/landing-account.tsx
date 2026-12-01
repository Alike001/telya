"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

/** Someone already signed in on this device should not be asked to sign in. Display only; nothing is authorized here. */
export function LandingAccount() {
  const [known, setKnown] = useState(false);
  useEffect(() => {
    try { setKnown(window.localStorage.getItem("privy:token") !== null); } catch { /* show the link */ }
  }, []);
  return <div>{!known && <Link className="plain" href="/signin">Sign in</Link>}<Link className="button" href="/app">Open Telya</Link></div>;
}
