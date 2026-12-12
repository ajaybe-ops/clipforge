import type { Metadata } from "next";
import { LandingView } from "@/components/marketing/landing-view";

export const metadata: Metadata = {
  title: "ClipForge — your long video. Ten short ones.",
  description:
    "Open-source, self-hosted clip factory. Transcribe, score, reframe to 9:16, caption and export — on your own machine, with no subscription.",
};

export default function MarketingPage() {
  return <LandingView />;
}
