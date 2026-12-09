import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "ClipForge — long videos in, viral shorts out",
    template: "%s · ClipForge",
  },
  description:
    "Open-source, self-hosted AI clip factory. Turn long videos and YouTube links into viral 9:16 clips with captions and AI thumbnails. Free forever, no watermarks.",
  keywords: [
    "open source",
    "video clips",
    "AI clips",
    "Opus Clip alternative",
    "self hosted",
    "whisper",
    "ollama",
    "ffmpeg",
  ],
  openGraph: {
    title: "ClipForge — free forever, self-hosted clip factory",
    description:
      "Transcribe, detect viral moments, reframe to 9:16, add karaoke captions and AI thumbnails. $0, offline-capable, no watermarks.",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#08080b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="noise min-h-screen bg-background font-sans text-foreground">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="min-h-[calc(100vh-4rem)] outline-none">
          {children}
        </main>
      </body>
    </html>
  );
}
