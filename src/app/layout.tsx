import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Inter } from "next/font/google";

import "./globals.css";
import "./app-ui.css";
import { Providers } from "./providers";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Telya: send digital dollars by saying so",
  description:
    "Tell Telya the payment outcome you want. Telya resolves, routes, tracks, and verifies the result.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.className}>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
