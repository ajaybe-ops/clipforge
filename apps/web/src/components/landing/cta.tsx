import Link from "next/link";
import { ArrowRight, Github, Heart, Scissors } from "lucide-react";
import { GITHUB_URL } from "@/lib/site";

export function LandingCTA() {
  return (
    <section className="relative overflow-hidden border-t border-white/[0.06] py-24">
      <div className="pointer-events-none absolute inset-0 bg-grid-dark bg-grid opacity-60 [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,black,transparent)]" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[360px] w-[700px] -translate-x-1/2 -translate-y-1/2 glow-violet opacity-60" />
      <div className="relative mx-auto max-w-3xl px-5 text-center sm:px-8">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
          <Scissors className="h-5 w-5 text-fuchsia-300" />
        </span>
        <h2 className="mt-6 text-3xl font-semibold tracking-tight sm:text-5xl">
          Your next viral clip is
          <br />
          <span className="text-gradient">already in your footage.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
          Run the studio, drop a video, and watch the pipeline work. No account.
          No credit card. No queue owned by someone else.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/studio"
            className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-black transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            Start forging clips
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-6 text-sm font-medium hover:bg-white/[0.07]"
          >
            <Github className="h-4 w-4" />
            Star the repo
          </a>
        </div>
        <p className="mt-6 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          Built with <Heart className="h-3 w-3 text-fuchsia-400" /> for creators who would rather
          own their stack.
        </p>
      </div>
    </section>
  );
}
