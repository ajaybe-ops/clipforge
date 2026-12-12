"use client";

/**
 * StageIndicator — the bottom console readout.
 *
 * Intent: a persistent, viewport-anchored strip of instrument text:
 * PIPELINE · STAGE 3 / 5 · REFRAMING · ETA 2m 14s. A 2px sodium line sits on
 * the literal bottom edge of the window and fills as work completes.
 */

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { stageLabels } from "@/lib/design-tokens";

export interface StageIndicatorProps {
  /** 0–4. */
  stageIndex: number;
  progress: number;
  etaSeconds?: number | null;
  status?: "idle" | "running" | "done" | "failed";
  className?: string;
}

function etaLabel(seconds?: number | null) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, "0")}s` : `${secs}s`;
}

export function StageIndicator({
  stageIndex,
  progress,
  etaSeconds,
  status = "running",
  className,
}: StageIndicatorProps) {
  const reduced = useReducedMotion();
  const index = Math.max(0, Math.min(stageLabels.length - 1, stageIndex));
  const clamped = Math.max(0, Math.min(100, progress));
  const stage = status === "done" ? "COMPLETE" : status === "failed" ? "FAILED" : stageLabels[index];

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-line bg-void/95 pb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      <div className="mx-auto flex h-9 max-w-content items-center gap-2 px-4 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-tertiary sm:px-6">
        <span className="hidden text-ink-secondary sm:inline">Pipeline</span>
        <span aria-hidden className="hidden text-line-strong sm:inline">
          ·
        </span>
        <span className="tabular-nums text-ink-secondary">
          Stage {index + 1} / {stageLabels.length}
        </span>
        <span aria-hidden className="text-line-strong">·</span>
        <span className={cn("truncate", status === "failed" ? "text-danger" : "text-ink")}>
          {stage}
        </span>
        <span aria-hidden className="text-line-strong">·</span>
        <span className="tabular-nums">ETA {status === "done" ? "0s" : etaLabel(etaSeconds)}</span>
        <span className="ml-auto tabular-nums text-ink-secondary">{Math.round(clamped)}%</span>
      </div>
      <div aria-hidden className="h-0.5 w-full bg-line/60">
        <motion.div
          initial={false}
          animate={{ width: `${clamped}%` }}
          transition={reduced ? { duration: 0 } : { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className={cn("h-full", status === "failed" ? "bg-danger" : "bg-accent")}
        />
      </div>
    </div>
  );
}
