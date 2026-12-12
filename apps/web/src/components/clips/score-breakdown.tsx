"use client";

/**
 * ScoreBreakdown — "why this clip" in five strokes.
 *
 * Intent: five 12px × 2px lines, always visible under the clip title. The
 * colour is semantic, the shape is a mark on a track. With `labels`, the
 * same data expands into a readable table inside the sheet.
 */

import * as React from "react";
import type { ScoreBreakdown as Scores } from "@clipforge/shared";
import { cn } from "@/lib/utils";

const METRICS: Array<{ key: keyof Scores; label: string; blurb: string }> = [
  { key: "hook", label: "Hook", blurb: "How fast the first line earns attention." },
  { key: "emotion", label: "Emotion", blurb: "How much feeling the moment carries." },
  { key: "quotability", label: "Quotable", blurb: "Whether a line can stand alone." },
  { key: "retention", label: "Retention", blurb: "How likely a viewer stays to the end." },
  { key: "shareability", label: "Shareable", blurb: "How likely someone sends it on." },
];

function tone(value: number) {
  if (value >= 80) return "bg-score-high";
  if (value >= 60) return "bg-score-mid";
  return "bg-score-low";
}

export interface ScoreBreakdownProps {
  scores: Scores;
  showLabels?: boolean;
  className?: string;
}

export function ScoreBreakdown({ scores, showLabels = false, className }: ScoreBreakdownProps) {
  const summary = METRICS.map((metric) => `${metric.label} ${Math.round(scores[metric.key])}`).join(", ");

  if (showLabels) {
    return (
      <dl aria-label="Score breakdown" className={cn("grid gap-2.5", className)}>
        {METRICS.map((metric) => {
          const value = Math.max(0, Math.min(100, scores[metric.key]));
          return (
            <div key={metric.key} className="grid grid-cols-[84px_minmax(0,1fr)_36px] items-center gap-3">
              <dt className="text-[12px] text-ink-secondary">{metric.label}</dt>
              <dd>
                <div className="h-0.5 w-full bg-line">
                  <div
                    className={cn("h-full", tone(value))}
                    style={{ width: `${value}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] leading-4 text-ink-tertiary">{metric.blurb}</p>
              </dd>
              <dd className="text-right font-mono text-[11px] tabular-nums text-ink-secondary">
                {Math.round(value)}
              </dd>
            </div>
          );
        })}
      </dl>
    );
  }

  return (
    <div
      role="img"
      aria-label={`Score breakdown: ${summary}`}
      className={cn("flex items-center gap-1", className)}
    >
      {METRICS.map((metric) => {
        const value = Math.max(0, Math.min(100, scores[metric.key]));
        return (
          <span
            key={metric.key}
            title={`${metric.label} ${Math.round(value)} — ${metric.blurb}`}
            className="h-0.5 w-3 overflow-hidden rounded-full bg-line"
          >
            <span
              className={cn("block h-full", tone(value))}
              style={{ width: `${value}%` }}
            />
          </span>
        );
      })}
    </div>
  );
}
