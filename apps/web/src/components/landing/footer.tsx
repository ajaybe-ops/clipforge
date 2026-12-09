import Link from "next/link";
import { Github, Scissors } from "lucide-react";
import {
  GITHUB_API_DOCS_URL,
  GITHUB_CONTRIBUTING_URL,
  GITHUB_LICENSE_URL,
  GITHUB_PRIVACY_URL,
  GITHUB_URL,
} from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-black/20">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-5 py-12 sm:px-8 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-violet-500 via-fuchsia-500 to-orange-400">
              <Scissors className="h-3.5 w-3.5 text-white" />
            </span>
            <span className="text-sm font-semibold">
              Clip<span className="text-gradient-brand">Forge</span>
            </span>
          </Link>
          <p className="mt-3 text-xs leading-6 text-muted-foreground">
            Open-source AI clip factory. Long video in, viral shorts out.
            Self-hosted, watermark-free, $0 forever.
          </p>
          <p className="mt-4 text-[11px] text-muted-foreground">
            AGPL-3.0 · Built with faster-whisper, Ollama, FFmpeg &amp; MinIO.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-10 text-xs sm:grid-cols-3">
          <div>
            <p className="mb-3 font-semibold text-foreground">Product</p>
            <ul className="space-y-2 text-muted-foreground">
              <li><Link href="/studio" className="hover:text-foreground">Studio</Link></li>
              <li><Link href="/#features" className="hover:text-foreground">Features</Link></li>
              <li><Link href="/#how" className="hover:text-foreground">How it works</Link></li>
              <li><Link href="/#faq" className="hover:text-foreground">FAQ</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 font-semibold text-foreground">Developers</p>
            <ul className="space-y-2 text-muted-foreground">
              <li><a href={GITHUB_URL} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:text-foreground"><Github className="h-3 w-3" /> GitHub</a></li>
              <li><Link href="/api/health" className="hover:text-foreground">Health API</Link></li>
              <li><Link href="/api/capabilities" className="hover:text-foreground">Capabilities</Link></li>
              <li><a href={GITHUB_API_DOCS_URL} target="_blank" rel="noreferrer noopener" className="hover:text-foreground">REST docs</a></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 font-semibold text-foreground">Legal</p>
            <ul className="space-y-2 text-muted-foreground">
              <li><a href={GITHUB_LICENSE_URL} target="_blank" rel="noreferrer noopener" className="hover:text-foreground">AGPL-3.0</a></li>
              <li><a href={GITHUB_PRIVACY_URL} target="_blank" rel="noreferrer noopener" className="hover:text-foreground">Privacy</a></li>
              <li><a href={GITHUB_CONTRIBUTING_URL} target="_blank" rel="noreferrer noopener" className="hover:text-foreground">Contribute</a></li>
            </ul>
          </div>
        </div>
      </div>
      <div className="border-t border-white/[0.06] px-5 py-5 text-center text-[11px] text-muted-foreground sm:px-8">
        © {new Date().getFullYear()} ClipForge contributors. No trackers, no cookies, no nonsense.
      </div>
    </footer>
  );
}
