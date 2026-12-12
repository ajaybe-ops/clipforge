"use client";

/**
 * ProgressFilmStrip — the universal progress language.
 *
 * Intent: never a spinner. 24 small 9:16 frames fill left to right with a
 * 60ms stagger, like a film strip being exposed. The percentage is set in
 * the editorial serif so it reads as a measured instrument value.
 */

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface ProgressFilmStripProps {
  value: number;
  segments?: number;
  label?: string;
  showPercent?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function ProgressFilmStrip({
  value,
  segments = 24,
  label,
  showPercent = false,
  size = "md",
  className,
}: ProgressFilmStripProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const filled = Math.round((clamped / 100) * segments);
  const reduced = useReducedMotion();

  return (
    <div className={cn("w-full", className)}>
      {label || showPercent ? (
        <div className="mb-2 flex items-end justify-between gap-3">
          {label ? (
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-tertiary">
              {label}
            </span>
          ) : (
            <span />
          )}
          {showPercent ? (
            <span className="font-serif text-2xl leading-none tracking-[-0.02em] text-ink">
              {clamped}%
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label={label ?? "Progress"}
        className={cn("flex w-full items-end gap-1", size === "sm" ? "h-3" : "h-4")}
      >
        {Array.from({ length: segments }).map((_, index) => {
          const isFilled = index < filled;
          return (
            <motion.span
              key={index}
              aria-hidden
              initial={false}
              animate={{
                opacity: isFilled ? 1 : 0.35,
                scaleY: isFilled ? 1 : 0.72,
              }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: 0.2, delay: isFilled ? index * 0.012 : 0, ease: [0.16, 1, 0.3, 1] }
              }
              className={cn(
                "h-full flex-1 origin-bottom rounded-[1px]",
                isFilled ? "bg-accent" : "bg-line-strong",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}
