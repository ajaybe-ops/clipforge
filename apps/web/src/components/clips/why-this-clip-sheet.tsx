"use client";

/**
 * WhyThisClipSheet — the editorial defense.
 *
 * Intent: a bottom sheet that answers the only question a creator asks:
 * "why this moment?" Full transcript with the hook line lit in sodium, the
 * five scores explained in plain English, and the model's reasoning. No
 * charts, no radar plots.
 */

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import type { ClipDTO } from "@clipforge/shared";
import { ViralityBadge } from "./virality-badge";
import { ScoreBreakdown } from "./score-breakdown";
import { Button } from "@/components/ui/button";

export interface WhyThisClipSheetProps {
  clip: ClipDTO | null;
  open: boolean;
  onClose: () => void;
  onDownload?: (clip: ClipDTO) => void;
}

function clock(totalSeconds: number) {
  const safe = Math.max(0, Math.round(totalSeconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function WhyThisClipSheet({ clip, open, onClose, onDownload }: WhyThisClipSheetProps) {
  const [mounted, setMounted] = React.useState(false);
  const reduced = useReducedMotion();
  const titleId = React.useId();

  React.useEffect(() => setMounted(true), []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && clip ? (
        <div className="fixed inset-0 z-[95]">
          <motion.button
            type="button"
            aria-label="Close"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
            transition={
              reduced
                ? { duration: 0 }
                : { type: "spring", stiffness: 320, damping: 32 }
            }
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[90vh] w-full max-w-[760px] overflow-y-auto rounded-t-2xl border border-line-strong bg-elevated pb-[env(safe-area-inset-bottom)]"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-elevated px-5 py-4">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="font-serif text-xl leading-tight tracking-[-0.01em] text-ink"
                >
                  Why this clip
                </h2>
                <p className="mt-1 font-mono text-[11px] text-ink-tertiary">
                  {clock(clip.startSeconds)}–{clock(clip.endSeconds)} · {Math.round(clip.durationSeconds)}s
                  · rank {clip.rank}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <ViralityBadge score={clip.viralityScore} size="md" />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="grid h-8 w-8 place-items-center rounded-md text-ink-tertiary transition-colors hover:bg-panel hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-6 px-5 py-5">
              <section>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
                  Transcript · hook highlighted
                </p>
                <p className="mt-2 text-sm leading-7 text-ink-secondary">
                  {clip.hookLine && clip.transcriptText.includes(clip.hookLine) ? (
                    <>
                      {clip.transcriptText.split(clip.hookLine)[0]}
                      <mark className="rounded-[2px] bg-accent/15 px-0.5 text-accent">
                        {clip.hookLine}
                      </mark>
                      {clip.transcriptText.split(clip.hookLine).slice(1).join(clip.hookLine)}
                    </>
                  ) : (
                    clip.transcriptText
                  )}
                </p>
              </section>

              <section>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
                  Five-axis read
                </p>
                <ScoreBreakdown scores={clip.scores} showLabels className="mt-3" />
              </section>

              <section className="rounded-lg border border-line bg-inset p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
                  Why we picked this
                </p>
                <p className="mt-2 text-[13px] leading-6 text-ink-secondary">
                  {clip.reasoning || "A strong standalone moment with a clear hook."}
                </p>
              </section>
            </div>

            {onDownload ? (
              <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-tertiary">
                  {clip.status === "ready" ? "Ready to post" : `${clip.status}…`}
                </p>
                <Button size="lg" onClick={() => onDownload(clip)}>
                  Download clip
                </Button>
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
