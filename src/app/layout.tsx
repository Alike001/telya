import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Overpass } from "next/font/google";

import "./globals.css";
import "./app-ui.css";
import "./line.css";
import { Providers } from "./providers";

const overpass = Overpass({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Telya: say where, watch it arrive",
  description:
    "Tell Telya the payment outcome you want. Telya resolves, routes, tracks, and verifies the result.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={overpass.className}>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
