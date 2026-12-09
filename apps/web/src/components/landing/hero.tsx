"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Captions,
  Check,
  Cpu,
  Github,
  Play,
  Scissors,
  Sparkles,
  Wand2,
  Zap,
} from "lucide-react";
import { Badge } from "@clipforge/ui";
import { GITHUB_URL } from "@/lib/site";

const STAGES = [
  { label: "Transcribing", value: 100, detail: "large-v3 · 18,402 words" },
  { label: "Finding viral moments", value: 100, detail: "8 candidates · best 92" },
  { label: "Rendering 3 / 8", value: 64, detail: "1080×1920 · NVENC" },
  { label: "Thumbnails", value: 22, detail: "FLUX schnell · 3 variants" },
];

export function Hero() {
  return (
    <section className="relative overflow-hidden pb-16 pt-14 sm:pb-24 sm:pt-20">
      <div className="pointer-events-none absolute inset-0 grid-bg" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 glow-violet opacity-70" />
      <div className="pointer-events-none absolute -right-40 top-40 h-[380px] w-[380px] glow-orange" />

      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr]">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <Badge variant="brand" className="mb-5 gap-1.5 px-3 py-1 text-[11px]">
            <Zap className="h-3 w-3" />
            AGPL-3.0 · self-hosted · $0 forever
          </Badge>

          <h1 className="max-w-2xl text-4xl font-semibold leading-[1.03] tracking-[-0.03em] sm:text-6xl lg:text-[68px]">
            Long videos in.
            <br />
            <span className="text-gradient">Viral shorts out.</span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
            ClipForge transcribes, finds the moments worth posting, reframes to 9:16,
            burns karaoke captions, and generates thumbnails — all on your own machine.
            No API keys. No watermarks. No paywall.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/studio"
              className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-black shadow-xl shadow-white/10 transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              <Scissors className="h-4 w-4" />
              Open the studio
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-6 text-sm font-medium backdrop-blur transition-colors hover:bg-white/[0.07]"
            >
              <Github className="h-4 w-4" />
              Self-host it
            </a>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            {[
              "No signup",
              "Runs offline",
              "GPU auto-detect",
              "Your footage stays yours",
            ].map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                {item}
              </span>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto w-full max-w-md lg:max-w-none"
        >
          <div className="pointer-events-none absolute -inset-6 rounded-[32px] bg-gradient-to-br from-violet-500/20 via-fuchsia-500/10 to-orange-400/15 blur-2xl" />
          <div className="relative grid gap-4 sm:grid-cols-[1.25fr_0.75fr]">
            <div className="glass rounded-2xl p-4 shadow-2xl shadow-black/50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500">
                    <Scissors className="h-3.5 w-3.5 text-white" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold">The Alex Hormozi episode</p>
                    <p className="text-[10px] text-muted-foreground">1:42:18 · 8 clips</p>
                  </div>
                </div>
                <Badge variant="success" className="text-[9px]">
                  live
                </Badge>
              </div>

              <div className="relative mt-4 aspect-[9/16] overflow-hidden rounded-xl border border-white/10 bg-[radial-gradient(circle_at_30%_20%,#4338ca_0%,#111827_45%,#050507_100%)]">
                <div className="absolute inset-0 bg-grid-dark bg-grid opacity-40" />
                <div className="absolute left-1/2 top-[38%] h-24 w-24 -translate-x-1/2 rounded-full bg-gradient-to-b from-orange-200/70 to-orange-500/10 blur-[2px]" />
                <div className="absolute left-1/2 top-[34%] h-28 w-28 -translate-x-1/2 rounded-full border border-white/10" />
                <div className="absolute inset-x-4 top-4 flex items-center justify-between">
                  <span className="rounded-full border border-orange-300/40 bg-orange-500/20 px-2 py-0.5 text-[9px] font-bold text-orange-200">
                    VIRALITY 92
                  </span>
                  <span className="rounded-full bg-black/50 px-2 py-0.5 text-[9px] text-white/70">
                    0:38
                  </span>
                </div>
                <div className="absolute inset-x-4 bottom-8 text-center">
                  <p className="text-[22px] font-black uppercase leading-[1.02] tracking-tight text-white [text-shadow:0_3px_0_#000,0_0_18px_rgba(0,0,0,.7)]">
                    STOP DOING
                    <br />
                    <span className="text-yellow-300">THIS</span> IF YOU
                    <br />
                    WANT TO GROW
                  </p>
                </div>
                <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-violet-500 via-fuchsia-500 to-orange-400" />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {[0, 1, 2].map((variant) => (
                  <div
                    key={variant}
                    className={`relative aspect-[9/16] overflow-hidden rounded-lg border ${
                      variant === 0 ? "border-fuchsia-400/70" : "border-white/10"
                    } bg-gradient-to-br ${
                      variant === 0
                        ? "from-violet-600/60 to-black"
                        : variant === 1
                          ? "from-orange-600/50 to-black"
                          : "from-cyan-600/40 to-black"
                    }`}
                  >
                    <span className="absolute inset-x-1 bottom-1 text-center text-[7px] font-bold uppercase leading-tight text-white/80">
                      Nobody tells you this
                    </span>
                    {variant === 0 ? (
                      <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-fuchsia-400" />
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="glass rounded-2xl p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                    Pipeline
                  </span>
                  <span className="flex items-center gap-1 text-[9px] text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    local
                  </span>
                </div>
                <div className="space-y-3">
                  {STAGES.map((stage, index) => (
                    <div key={stage.label}>
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        <span className="font-medium">{stage.label}</span>
                        <span className="text-muted-foreground">{stage.value}%</span>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${stage.value}%` }}
                          transition={{ delay: 0.45 + index * 0.18, duration: 0.9 }}
                          className={`h-full rounded-full ${
                            stage.value === 100
                              ? "bg-emerald-400"
                              : "bg-gradient-to-r from-violet-400 to-fuchsia-400"
                          } ${stage.value < 100 ? "animate-pulse" : ""}`}
                        />
                      </div>
                      <p className="mt-1 text-[9px] text-muted-foreground">{stage.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass rounded-2xl p-3.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-orange-500/15">
                    <Wand2 className="h-4 w-4 text-orange-300" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold">Thumbnail studio</p>
                    <p className="text-[9px] text-muted-foreground">3 FLUX variants</p>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5">
                  {[
                    ["Hook", 94],
                    ["Emotion", 81],
                    ["Quotable", 88],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center gap-2 text-[9px]">
                      <span className="w-12 text-muted-foreground">{label}</span>
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-400 to-orange-300"
                          style={{ width: `${value}%` }}
                        />
                      </div>
                      <span className="w-5 text-right font-mono">{value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3.5">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-emerald-300" />
                  <p className="text-[11px] font-semibold text-emerald-200">RTX 4090 detected</p>
                </div>
                <p className="mt-1 text-[10px] text-emerald-200/60">
                  4.2× realtime · NVENC · 0 cloud calls
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7 }}
        className="relative mx-auto mt-16 grid w-full max-w-5xl grid-cols-2 gap-4 px-5 sm:mt-20 sm:grid-cols-4 sm:px-8"
      >
        {[
          { icon: Zap, value: "$0", label: "forever, no tiers" },
          { icon: Captions, value: "10", label: "caption styles" },
          { icon: Play, value: "9:16", label: "auto-reframe" },
          { icon: Sparkles, value: "3", label: "AI thumbs / clip" },
        ].map((stat) => (
          <div key={stat.label} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
            <stat.icon className="h-4 w-4 text-fuchsia-300" />
            <div>
              <p className="text-lg font-semibold leading-none">{stat.value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                {stat.label}
              </p>
            </div>
          </div>
        ))}
      </motion.div>
    </section>
  );
}
