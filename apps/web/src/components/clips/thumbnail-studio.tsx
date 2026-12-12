"use client";

/**
 * ThumbnailStudio — split proofing table.
 *
 * Intent: 60/40. The chosen 9:16 frame is large enough to judge; the three
 * variants stack like contact sheets with their real A/B counts. Selecting a
 * variant persists to the clip (POST /thumbnail-ab) and the download uses
 * that exact frame.
 *
 * Deliberately absent: an inline headline editor and a "regenerate" button.
 * The worker burns overlay text server-side and there is no regenerate
 * endpoint yet, so offering either would be a button that lies. The panel
 * keeps to what the pipeline can actually deliver today.
 */

import * as React from "react";
import { Download, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface ThumbnailStudioProps {
  variants: string[];
  selected: number;
  title: string;
  stats?: Array<{ variant: number; impressions: number; clicks: number }>;
  onSelect: (index: number) => void;
  onDownload: () => void;
  onClose?: () => void;
  busy?: boolean;
  className?: string;
}

export function ThumbnailStudio({
  variants,
  selected,
  title,
  stats,
  onSelect,
  onDownload,
  onClose,
  busy = false,
  className,
}: ThumbnailStudioProps) {
  const active = variants[selected] ?? variants[0] ?? null;

  const statFor = (index: number) => stats?.find((row) => row.variant === index);

  return (
    <div className={cn("grid gap-5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]", className)}>
      <section aria-label="Selected thumbnail preview" className="min-w-0">
        <div
          className="relative mx-auto aspect-[9/16] w-auto max-w-full overflow-hidden rounded-frame border border-line bg-inset"
          style={{ height: "min(56vh, 620px)" }}
        >
          {active ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={active} alt={`Thumbnail for ${title}`} className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full place-items-center">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-tertiary">
                No thumbnail yet
              </p>
            </div>
          )}
          <span className="absolute left-2.5 top-2.5 rounded-[3px] border border-white/15 bg-black/65 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-white/70">
            9:16 · 1080×1920
          </span>
        </div>
        <p className="mt-2 truncate text-center font-serif text-[15px] tracking-[-0.01em] text-ink">
          {title}
        </p>
      </section>

      <section aria-label="Thumbnail variants" className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
          Variants · click to proof
        </p>
        <div className="mt-2.5 space-y-2">
          {variants.map((variant, index) => {
            const isSelected = index === selected;
            const stat = statFor(index);
            return (
              <button
                key={`${variant}-${index}`}
                type="button"
                onClick={() => onSelect(index)}
                aria-pressed={isSelected}
                aria-label={`Thumbnail variant ${index + 1}`}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md border p-1.5 text-left transition-colors",
                  isSelected
                    ? "border-accent bg-accent/[0.06]"
                    : "border-line hover:border-line-strong",
                )}
              >
                <span className="relative block h-[74px] w-[42px] shrink-0 overflow-hidden rounded-[4px] bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={variant} alt="" className="h-full w-full object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-ink-tertiary">
                    Variant {index + 1}
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] text-ink-secondary">
                    {isSelected ? "Selected" : "Click to proof"}
                  </span>
                  {stat ? (
                    <span className="mt-1 block font-mono text-[10px] tabular-nums text-ink-tertiary">
                      {stat.impressions} imp · {stat.clicks} clicks
                    </span>
                  ) : null}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "mr-1 h-1.5 w-1.5 rounded-full",
                    isSelected ? "bg-accent" : "bg-line-strong",
                  )}
                />
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <Button variant="primary" size="lg" onClick={onDownload} disabled={busy || !active}>
            <Download className="h-4 w-4" />
            Download PNG
          </Button>
          {onClose ? (
            <Button variant="secondary" size="lg" onClick={onClose}>
              <X className="h-4 w-4" />
              Back to the cuts
            </Button>
          ) : null}
        </div>
        <p className="mt-2 text-[11px] leading-4 text-ink-tertiary">
          The chosen variant is saved to this clip. The download is that exact
          frame, not a re-render.
        </p>
      </section>
    </div>
  );
}
