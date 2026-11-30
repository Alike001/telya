import type { Metadata } from "next";
import { AppExperience } from "../components/app-experience";

export const metadata: Metadata = { title: "Telya" };

export default function AppPage() {
  return <AppExperience />;
}
