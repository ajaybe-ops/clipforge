"use client";

/**
 * ReelTimeline — "THE REEL".
 *
 * Intent: the full source video as a strip of film. A sodium playhead scans
 * left to right as work progresses; detected moments appear above the strip
 * as seismograph ticks, taller for stronger scores. The component is a
 * progressbar to assistive tech, not just decoration.
 */

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface TimelineMarker {
  id: string;
  /** Seconds into the source video. */
  at: number;
  /** 0–100. Drives tick height and colour. */
  score?: number;
  label?: string;
}

export interface ReelTimelineProps {
  durationSeconds: number;
  /** Pipeline progress, 0–100. */
  progress: number;
  markers?: TimelineMarker[];
  title?: string;
  className?: string;
}

function clock(totalSeconds: number) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function ReelTimeline({
  durationSeconds,
  progress,
  markers = [],
  title = "SOURCE REEL",
  className,
}: ReelTimelineProps) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, progress));
  const playhead = (clamped / 100) * durationSeconds;

  return (
    <section
      aria-label="Source reel timeline"
      className={cn("w-full", className)}
    >
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-tertiary">
          {title}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-ink-tertiary">
          {clock(playhead)} / {clock(durationSeconds)}
        </span>
      </div>

      <div className="relative mt-3 h-20">
        {/* Marker rail */}
        <div className="absolute inset-x-0 top-0 h-5">
          {markers.map((marker) => {
            const left = Math.max(0, Math.min(100, (marker.at / Math.max(1, durationSeconds)) * 100));
            const score = Math.max(0, Math.min(100, marker.score ?? 0));
            const color =
              score >= 80 ? "bg-score-high" : score >= 60 ? "bg-score-mid" : "bg-score-low";
            return (
              <span
                key={marker.id}
                title={marker.label ?? `${clock(marker.at)} · score ${score}`}
                className={cn(
                  "absolute bottom-0 w-px -translate-x-1/2 rounded-full",
                  color,
                )}
                style={{ left: `${left}%`, height: `${6 + (score / 100) * 14}px` }}
              />
            );
          })}
        </div>

        {/* Film strip */}
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clamped)}
          aria-label="Transcription and render progress"
          className="absolute inset-x-0 bottom-0 h-14 overflow-hidden rounded-frame border border-line bg-inset"
        >
          <div aria-hidden className="flex h-full w-full">
            {Array.from({ length: 16 }).map((_, index) => (
              <div
                key={index}
                className={cn(
                  "relative h-full flex-1 border-r border-black/50 last:border-r-0",
                  index % 2 === 0 ? "bg-white/[0.035]" : "bg-white/[0.015]",
                )}
              >
                <span className="absolute inset-x-1 top-1 h-0.5 bg-black/40" />
                <span className="absolute inset-x-1 bottom-1 h-0.5 bg-black/40" />
              </div>
            ))}
          </div>

          {/* Exposed portion */}
          <motion.div
            aria-hidden
            initial={false}
            animate={{ width: `${clamped}%` }}
            transition={reduced ? { duration: 0 } : { duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-accent/[0.07] to-accent/[0.16]"
          />

          {/* Playhead */}
          <motion.div
            aria-hidden
            initial={false}
            animate={{ left: `${clamped}%` }}
            transition={reduced ? { duration: 0 } : { duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-y-0 w-px bg-accent"
          >
            <span className="absolute -left-[3px] top-0 h-[6px] w-[7px] bg-accent [clip-path:polygon(0_0,100%_0,50%_100%)]" />
            <span className="absolute -left-6 top-1/2 -translate-y-1/2 bg-void px-1 font-mono text-[9px] tabular-nums text-accent">
              {clock(playhead)}
            </span>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
