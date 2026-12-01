import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Instrument_Sans } from "next/font/google";

import "./globals.css";
import "./app-ui.css";
import "./theme.css";
import { Providers } from "./providers";

const sans = Instrument_Sans({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Telya. Say it. Touch. It’s there.",
  description:
    "Tell Telya the payment outcome you want. Telya resolves, routes, tracks, and verifies the result.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={sans.className}>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
