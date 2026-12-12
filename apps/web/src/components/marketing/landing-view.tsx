"use client";

/**
 * LandingView — "Criterion Collection meets Teenage Engineering".
 *
 * Intent: a marketing page that behaves like a title card, not a SaaS deck.
 * Editorial serif carries the argument; mono carries the facts; one sodium
 * accent marks the single idea that matters (no subscription). No floating
 * 3D dashboard, no carousel, no decorative icon grid. The product mock is
 * the actual bay, so the promise and the tool stay in sync.
 */

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { GITHUB_URL, GITHUB_LICENSE_URL } from "@/lib/site";
import { EditingBayMock } from "./editing-bay-mock";

const PIPELINE = [
  { id: "01", label: "Transcribe", detail: "Word-level timestamps. Vosk offline, faster-whisper in Docker." },
  { id: "02", label: "Detect", detail: "Five-axis scoring: hook, emotion, quotability, retention, shareability." },
  { id: "03", label: "Reframe", detail: "Face-tracked 9:16 crops instead of a centre-cut guess." },
  { id: "04", label: "Caption", detail: "Karaoke word timing burned in, style chosen per export." },
  { id: "05", label: "Export", detail: "Vertical MP4, three thumbnail variants, safe zones per platform." },
];

const COMPARISON = [
  {
    title: "Watermarks",
    theirs: "On the free tier, on every clip.",
    ours: "None. The render is yours.",
  },
  {
    title: "Subscriptions",
    theirs: "Per seat, per month, per minute.",
    ours: "$0. Your machine, your electricity.",
  },
  {
    title: "Upload caps",
    theirs: "Your file leaves your network.",
    ours: "It stays on your disk.",
  },
];

const HARDWARE = [
  { part: "CPU", minimum: "4 cores", comfortable: "8 cores" },
  { part: "RAM", minimum: "8 GB", comfortable: "16 GB" },
  { part: "Disk", minimum: "2 GB / hour", comfortable: "SSD" },
  { part: "GPU", minimum: "optional", comfortable: "CUDA accelerates" },
];

const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
} as const;

export function LandingView() {
  const reduced = useReducedMotion();

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-grid-faint bg-grid opacity-50 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black_10%,transparent_75%)]"
      />

      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative mx-auto grid w-full max-w-content gap-12 px-5 pb-20 pt-16 sm:px-6 sm:pt-24 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-center lg:gap-10 lg:pb-28">
        <div className="max-w-[660px]">
          <motion.p
            initial={reduced ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-tertiary"
          >
            Open-source clip factory
          </motion.p>

          <motion.h1
            initial={reduced ? undefined : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="mt-5 font-serif text-[clamp(44px,7.2vw,76px)] leading-[1.02] tracking-[-0.03em] text-ink"
          >
            Your long video.
            <br />
            Ten short ones.
            <br />
            <span className="text-accent">No subscription.</span>
          </motion.h1>

          <motion.p
            initial={reduced ? undefined : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6 max-w-[46ch] text-[15px] leading-7 text-ink-secondary"
          >
            Open-source. Self-hosted. Runs on your machine.
          </motion.p>

          <motion.div
            initial={reduced ? undefined : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <Link
              href="/new"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors duration-micro hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-void"
            >
              Start processing
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-md border border-line-strong px-5 text-sm font-medium text-ink transition-colors duration-micro hover:border-ink-tertiary hover:bg-panel"
            >
              View on GitHub
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </motion.div>

          <p className="mt-6 font-mono text-[11px] leading-5 text-ink-tertiary">
            No account · no credit card · MIT licensed · ffmpeg + whisper
          </p>
        </div>

        <motion.div
          initial={reduced ? undefined : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          className="relative lg:-mr-8"
        >
          <EditingBayMock />
        </motion.div>
      </section>

      {/* ── Pipeline ─────────────────────────────────────────── */}
      <section
        id="pipeline"
        className="relative border-y border-line bg-panel/40"
      >
        <div className="mx-auto w-full max-w-content px-5 py-20 sm:px-6">
          <motion.div {...reveal} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-tertiary">
              The pipeline
            </p>
            <h2 className="mt-3 max-w-[22ch] font-serif text-[clamp(30px,4vw,44px)] leading-[1.1] tracking-[-0.02em] text-ink">
              Five stages. No black box.
            </h2>
          </motion.div>

          <div className="mt-10 overflow-x-auto pb-2 scrollbar-none">
            <ol className="flex min-w-[820px] items-stretch gap-0">
              {PIPELINE.map((stage, index) => (
                <motion.li
                  key={stage.id}
                  initial={reduced ? undefined : { opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{
                    duration: 0.42,
                    delay: index * 0.08,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="relative flex-1 border-l border-line px-4 first:border-l-0 first:pl-0"
                >
                  <span className="font-mono text-[10px] tabular-nums tracking-[0.14em] text-ink-tertiary">
                    {stage.id}
                  </span>
                  <p className="mt-3 font-serif text-lg leading-tight tracking-[-0.01em] text-ink">
                    {stage.label}
                  </p>
                  <p className="mt-2 max-w-[24ch] font-mono text-[10px] leading-4 text-ink-tertiary">
                    {stage.detail}
                  </p>
                  <span
                    aria-hidden
                    className="mt-5 flex h-4 items-center gap-1 border-t border-line pt-1.5"
                  >
                    {Array.from({ length: 9 }).map((_, hole) => (
                      <span key={hole} className="h-1.5 w-1.5 rounded-[1px] bg-line-strong" />
                    ))}
                  </span>
                </motion.li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ── Comparison ───────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-content px-5 py-20 sm:px-6">
        <motion.div {...reveal} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-tertiary">
            The difference
          </p>
          <h2 className="mt-3 max-w-[26ch] font-serif text-[clamp(30px,4vw,44px)] leading-[1.1] tracking-[-0.02em] text-ink">
            Three things Opus Clip charges for. We don&rsquo;t.
          </h2>
        </motion.div>

        <div className="mt-10 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
          {COMPARISON.map((row, index) => (
            <motion.div
              key={row.title}
              initial={reduced ? undefined : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{
                duration: 0.42,
                delay: index * 0.08,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="bg-void p-5 sm:p-6"
            >
              <h3 className="font-serif text-xl leading-tight tracking-[-0.01em] text-ink">
                {row.title}
              </h3>
              <p className="mt-3 font-mono text-[11px] leading-5 text-ink-tertiary line-through decoration-danger/50">
                {row.theirs}
              </p>
              <p className="mt-2 font-mono text-[11px] leading-5 text-ink-secondary">
                {row.ours}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Hardware ─────────────────────────────────────────── */}
      <section id="hardware" className="border-y border-line bg-panel/40">
        <div className="mx-auto grid w-full max-w-content gap-10 px-5 py-20 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <motion.div {...reveal} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-tertiary">
              Hardware
            </p>
            <h2 className="mt-3 font-serif text-[clamp(34px,5vw,56px)] leading-[1.05] tracking-[-0.03em] text-ink">
              Runs on a laptop.
            </h2>
            <p className="mt-4 max-w-[40ch] text-sm leading-7 text-ink-secondary">
              A CPU is enough. A GPU makes it quicker. Nothing is sent to a
              server you do not own, and nothing stops working when a pricing
              page changes.
            </p>
          </motion.div>

          <motion.div
            {...reveal}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden rounded-lg border border-line"
          >
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">Recommended hardware</caption>
              <thead>
                <tr className="border-b border-line bg-void">
                  {["Part", "Minimum", "Comfortable"].map((head) => (
                    <th
                      key={head}
                      scope="col"
                      className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-tertiary"
                    >
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {HARDWARE.map((row) => (
                  <tr key={row.part} className="border-b border-line last:border-b-0">
                    <th
                      scope="row"
                      className="px-4 py-3 text-[13px] font-medium text-ink"
                    >
                      {row.part}
                    </th>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                      {row.minimum}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-tertiary">
                      {row.comfortable}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </motion.div>
        </div>
      </section>

      {/* ── Closing ──────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-content px-5 py-24 text-center sm:px-6">
        <h2 className="mx-auto max-w-[20ch] font-serif text-[clamp(34px,5.4vw,60px)] leading-[1.04] tracking-[-0.03em] text-ink">
          The bay is yours.
        </h2>
        <p className="mx-auto mt-4 max-w-[44ch] text-sm leading-7 text-ink-secondary">
          Drop a file in. Watch the reel get cut. Take the clips.
        </p>
        <Link
          href="/new"
          className="mt-8 inline-flex h-11 items-center justify-center gap-2 rounded-md bg-accent px-6 text-sm font-medium text-accent-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors duration-micro hover:bg-accent-hover"
        >
          Start processing
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      {/* ── Footer ───────────────────────────────────────────── */}
      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-content flex-col gap-3 px-5 py-6 font-mono text-[11px] text-ink-tertiary sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="uppercase tracking-[0.16em]">Clipforge</span>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="transition-colors hover:text-ink">
              GitHub
            </a>
            <a
              href={`${GITHUB_URL}#http-api`}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-ink"
            >
              Docs
            </a>
            <a
              href={`${GITHUB_URL}/issues`}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-ink"
            >
              Issues
            </a>
            <a
              href={GITHUB_LICENSE_URL}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-ink"
            >
              License (MIT)
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
