import type { Metadata } from "next";
import { ConnectPage } from "./connect-page";

export const metadata: Metadata = { title: "Use Telya in your AI app", description: "Add Telya to Claude, ChatGPT, Cursor or any AI app that speaks MCP, and pay people by asking." };

export default function Page() {
  return <ConnectPage />;
}
