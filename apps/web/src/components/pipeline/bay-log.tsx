"use client";

/**
 * BayLog — "THE BAY".
 *
 * Intent: the processing log as a film script, not a console. Timestamp in
 * mono on the left, a caret, then the line. New lines rise 8px and fade in;
 * after three seconds old lines dim to 60%. Only the last eight remain, so
 * the room stays quiet.
 */

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface BayLogEntry {
  id: string;
  /** Display timestamp, e.g. "00:42". */
  time: string;
  message: string;
  tone?: "default" | "accent" | "danger" | "success";
  /** Optional inline progress for stages like transcription. */
  progress?: number;
}

export interface BayLogProps {
  entries: BayLogEntry[];
  maxVisible?: number;
  className?: string;
}

const toneClass: Record<NonNullable<BayLogEntry["tone"]>, string> = {
  default: "text-ink-secondary",
  accent: "text-accent",
  danger: "text-danger",
  success: "text-success",
};

const BayLogRow = React.forwardRef<HTMLLIElement, { entry: BayLogEntry }>(
  function BayLogRow({ entry }, ref) {
    const [dim, setDim] = React.useState(false);

    React.useEffect(() => {
      const timer = window.setTimeout(() => setDim(true), 3000);
      return () => window.clearTimeout(timer);
    }, []);

    return (
      <motion.li
        ref={ref}
        layout="position"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: dim ? 0.6 : 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-[52px_12px_minmax(0,1fr)] items-baseline gap-2 py-1 font-mono text-[12px] leading-5"
      >
        <span className="tabular-nums text-ink-tertiary">{entry.time}</span>
        <span aria-hidden className="text-accent/70">
          ▸
        </span>
        <span className={cn("min-w-0 break-words", toneClass[entry.tone ?? "default"])}>
          {entry.message}
          {typeof entry.progress === "number" ? (
            <span className="ml-2 inline-flex items-center gap-1.5 align-middle">
              <span className="inline-flex h-2 w-20 overflow-hidden rounded-[1px] bg-line">
                <span
                  className="h-full bg-accent"
                  style={{ width: `${Math.max(0, Math.min(100, entry.progress))}%` }}
                />
              </span>
              <span className="tabular-nums text-ink-tertiary">{Math.round(entry.progress)}%</span>
            </span>
          ) : null}
        </span>
      </motion.li>
    );
  },
);

export function BayLog({ entries, maxVisible = 8, className }: BayLogProps) {
  const reduced = useReducedMotion();
  const visible = entries.slice(-maxVisible);
  const endRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (reduced) return;
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [visible.length, reduced]);

  return (
    <section aria-label="Processing log" className={cn("relative w-full", className)}>
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-tertiary">
          The bay · live log
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-tertiary">
          <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse-soft" />
          live
        </span>
      </div>

      <div className="mt-3 rounded-lg border border-line bg-inset px-3 py-2">
        <ul aria-live="polite" className="min-h-[184px]">
          <AnimatePresence initial={false} mode="popLayout">
            {visible.map((entry) => (
              <BayLogRow key={entry.id} entry={entry} />
            ))}
          </AnimatePresence>
        </ul>
        <div ref={endRef} />
      </div>
    </section>
  );
}
