import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { ToastProvider } from "@/components/ui/toast";

// Self-hosted so `next build` never needs Google Fonts (and the app keeps its
// offline, no-third-party-requests promise). Instrument Serif is OFL 1.1; the
// license sits beside the file in ./fonts/OFL.txt.
const instrumentSerif = localFont({
  src: "./fonts/InstrumentSerif-Regular.ttf",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-instrument-serif",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://clipforge.localhost:4317",
  ),
  title: {
    default: "ClipForge — your long video. Ten short ones.",
    template: "%s · ClipForge",
  },
  description:
    "An open-source, self-hosted clip factory. Transcribe, score, reframe to 9:16, caption and export — on your own machine, with no subscription.",
  keywords: [
    "open source",
    "video clips",
    "Opus Clip alternative",
    "self hosted",
    "ffmpeg",
    "whisper",
    "caption",
  ],
  openGraph: {
    title: "ClipForge — your long video. Ten short ones.",
    description:
      "Open-source. Self-hosted. Runs on your machine. Turn long videos into vertical clips with karaoke captions.",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${GeistSans.variable} ${GeistMono.variable} ${instrumentSerif.variable}`}
    >
      <body className="noise min-h-screen bg-void font-sans text-ink">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ToastProvider>
          <SiteHeader />
          <main id="main" tabIndex={-1} className="min-h-[calc(100vh-3.5rem)] outline-none">
            {children}
          </main>
        </ToastProvider>
      </body>
    </html>
  );
}
