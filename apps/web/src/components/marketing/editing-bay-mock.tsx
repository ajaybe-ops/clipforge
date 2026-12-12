"use client";

/**
 * EditingBayMock — the live instrument panel on the landing page.
 *
 * Intent: show the actual product surface instead of a fake dashboard
 * screenshot. It is the signature processing view — a source reel, a
 * seismograph of detected moments, the bay log, and the stage readout —
 * tilted in space with a slow scroll parallax. Everything is real UI
 * vocabulary, so the landing page cannot drift from the app.
 */

import * as React from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/utils";
import { ViralityBadge } from "@/components/clips/virality-badge";

const LOG_LINES = [
  { time: "00:42", text: "transcribing  82%", progress: 82 },
  { time: "00:58", text: "8 speakers detected" },
  { time: "01:03", text: "scoring 214 segments for virality" },
  { time: "01:11", text: "found moment at 04:22 — hook score 94" },
  { time: "01:18", text: "reframing to 9:16 · face lock" },
  { time: "01:26", text: "burning word-level captions" },
];

const MOMENTS = [
  { at: "04:22", score: 94 },
  { at: "12:08", score: 88 },
  { at: "27:41", score: 71 },
];

export function EditingBayMock({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  const [cursor, setCursor] = React.useState(reduced ? LOG_LINES.length : 2);
  const ref = React.useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const rotateY = useTransform(scrollYProgress, [0, 1], [-8, -3]);
  const lift = useTransform(scrollYProgress, [0, 1], [0, -10]);

  React.useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => {
      setCursor((value) => (value >= LOG_LINES.length ? 2 : value + 1));
    }, 1600);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const visible = LOG_LINES.slice(0, cursor);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <div
        className="pointer-events-none absolute -inset-x-10 -top-10 bottom-0 bg-grid-faint bg-grid opacity-60"
        aria-hidden
      />
      <div
        className="relative [perspective:1400px]"
        style={{ perspectiveOrigin: "70% 40%" }}
      >
        <motion.div
          style={reduced ? undefined : { rotateY, y: lift }}
          className="relative origin-center rounded-lg border border-line bg-panel"
        >
          {/* Title rail */}
          <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-tertiary">
              Source reel · 42:18
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-tertiary">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
              rec
            </span>
          </div>

          <div className="grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_132px]">
            <div className="min-w-0 space-y-3">
              {/* Reel strip */}
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-tertiary">
                    The reel
                  </span>
                  <span className="font-mono text-[9px] tabular-nums text-ink-tertiary">
                    27:04 / 42:18
                  </span>
                </div>
                <div className="relative mt-1.5 h-11">
                  <div className="absolute inset-x-0 top-0 flex h-2 items-end gap-1" aria-hidden>
                    {[6, 10, 4, 8, 12, 5, 9, 14, 7, 4, 10, 6, 11, 5, 8, 3].map((h, index) => (
                      <span
                        key={index}
                        className={cn(
                          "w-px rounded-full",
                          h >= 12 ? "bg-score-high" : h >= 8 ? "bg-score-mid" : "bg-score-low",
                        )}
                        style={{ height: `${h + 3}px`, opacity: 0.7 }}
                      />
                    ))}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 flex h-8 overflow-hidden rounded-[4px] border border-line bg-inset">
                    {Array.from({ length: 14 }).map((_, index) => (
                      <div
                        key={index}
                        className={cn(
                          "relative h-full flex-1 border-r border-black/50 last:border-r-0",
                          index % 2 === 0 ? "bg-white/[0.04]" : "bg-white/[0.02]",
                        )}
                      >
                        <span className="absolute inset-x-0.5 top-1 h-px bg-black/40" />
                        <span className="absolute inset-x-0.5 bottom-1 h-px bg-black/40" />
                      </div>
                    ))}
                    <motion.div
                      aria-hidden
                      initial={false}
                      animate={reduced ? { left: "64%" } : { left: ["0%", "100%"] }}
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { duration: 8, ease: "linear", repeat: Infinity }
                      }
                      className="absolute inset-y-0 w-px bg-accent"
                    >
                      <span className="absolute -left-[3px] top-0 h-1 w-[7px] bg-accent [clip-path:polygon(0_0,100%_0,50%_100%)]" />
                    </motion.div>
                  </div>
                </div>
              </div>

              {/* Bay log */}
              <div className="rounded-[6px] border border-line bg-inset px-2.5 py-2">
                <ul className="space-y-1 font-mono text-[10px] leading-4" aria-hidden>
                  {visible.map((line, index) => (
                    <motion.li
                      key={line.time}
                      initial={reduced ? undefined : { opacity: 0, y: 4 }}
                      animate={{ opacity: index === visible.length - 1 ? 1 : 0.55, y: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="grid grid-cols-[34px_10px_minmax(0,1fr)] gap-1.5"
                    >
                      <span className="tabular-nums text-ink-tertiary">{line.time}</span>
                      <span className="text-accent/70">▸</span>
                      <span className="truncate text-ink-secondary">
                        {line.text}
                        {line.progress ? (
                          <span className="ml-1.5 inline-flex h-1.5 w-10 overflow-hidden rounded-[1px] bg-line align-middle">
                            <span
                              className="h-full bg-accent"
                              style={{ width: `${line.progress}%` }}
                            />
                          </span>
                        ) : null}
                      </span>
                    </motion.li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Detected moments */}
            <div className="min-w-0 rounded-[6px] border border-line bg-inset p-2.5">
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-tertiary">
                Moments
              </p>
              <ul className="mt-2 space-y-2">
                {MOMENTS.map((moment, index) => (
                  <li key={moment.at} className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tabular-nums text-ink-secondary">
                      {moment.at}
                    </span>
                    <ViralityBadge score={moment.score} size="sm" label={`Moment ${index + 1}`} />
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t border-line pt-2">
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-tertiary">
                  10 cuts found
                </p>
              </div>
            </div>
          </div>

          {/* Status readout */}
          <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2 font-mono text-[9px] uppercase tracking-[0.12em] text-ink-tertiary">
            <span className="hidden sm:inline">Pipeline · stage 3 / 5</span>
            <span className="text-ink-secondary">Reframing</span>
            <span className="tabular-nums">ETA 2m 14s</span>
            <span className="tabular-nums text-ink-secondary">63%</span>
          </div>
          <div className="h-0.5 w-full bg-line/60" aria-hidden>
            <motion.div
              initial={false}
              animate={reduced ? { width: "63%" } : { width: ["8%", "96%"] }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: 9, ease: [0.16, 1, 0.3, 1], repeat: Infinity, repeatType: "reverse" }
              }
              className="h-full bg-accent"
            />
          </div>
        </motion.div>
      </div>
    </div>
  );
}
