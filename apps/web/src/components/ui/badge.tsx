"use client";

/**
 * Badge — a stamped label, not a pill.
 *
 * Intent: small rectangles with 4px corners. Mono uppercase for system
 * facts (STAGE 3, MP4), semantic colour only for scores and status. The
 * shape language never becomes a capsule unless it is a status dot.
 */

import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant =
  | "neutral"
  | "outline"
  | "accent"
  | "high"
  | "mid"
  | "low"
  | "danger"
  | "success";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  mono?: boolean;
}

const variants: Record<BadgeVariant, string> = {
  neutral: "border-line bg-panel text-ink-secondary",
  outline: "border-line-strong bg-transparent text-ink-secondary",
  accent: "border-accent/40 bg-accent/10 text-accent",
  high: "border-score-high/35 bg-score-high/10 text-score-high",
  mid: "border-score-mid/35 bg-score-mid/10 text-score-mid",
  low: "border-score-low/35 bg-score-low/10 text-score-low",
  danger: "border-danger/40 bg-danger/10 text-danger",
  success: "border-success/40 bg-success/10 text-success",
};

export function Badge({ variant = "neutral", mono = true, className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em]",
        mono && "font-mono",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
