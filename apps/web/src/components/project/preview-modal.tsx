"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  Captions,
  Copy,
  Download,
  Image as ImageIcon,
  Sparkles,
  X,
} from "lucide-react";
import {
  CAPTION_STYLES,
  EXPORT_PRESETS,
  formatDuration,
  getCaptionStyle,
  getExportPreset,
  suggestBestPostingTime,
  type ClipDTO,
} from "@clipforge/shared";
import { Badge } from "@clipforge/ui";
import { ScoreBars } from "@/components/project/score-bars";
import { coverThumbnail, scoreGrade } from "@/lib/clip-view";

interface PreviewModalProps {
  clip: ClipDTO | null;
  projectTitle: string;
  onClose: () => void;
  onCopy: () => void;
  onUpdate: (
    patch: Partial<Pick<ClipDTO, "captionStyle" | "exportPreset" | "selectedThumbnail">>,
  ) => void;
  onThumbnail: (variant: number) => void;
}

export function PreviewModal({
  clip,
  projectTitle,
  onClose,
  onCopy,
  onUpdate,
  onThumbnail,
}: PreviewModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const clipId = clip?.id ?? null;

  useEffect(() => {
    if (!clipId) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
      previous?.focus?.();
    };
  }, [clipId]);

  const style = clip ? getCaptionStyle(clip.captionStyle) : null;
  const preset = clip ? getExportPreset(clip.exportPreset) : null;
  const posting = preset ? suggestBestPostingTime(preset.platform) : null;
  const cover = clip ? coverThumbnail(clip) : null;

  return (
    <AnimatePresence>
      {clip ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/75 px-4 py-8 backdrop-blur-md sm:items-center"
          onClick={onClose}
          role="presentation"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="glass-strong my-auto w-full max-w-4xl overflow-hidden rounded-2xl shadow-2xl shadow-black/70"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${clip.title}`}
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{clip.title}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {projectTitle} · {formatDuration(clip.startSeconds)}–{formatDuration(clip.endSeconds)} ·{" "}
                  {preset?.label}
                </p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid max-h-[calc(100vh-9rem)] gap-0 overflow-y-auto md:grid-cols-[300px_1fr]">
              <div className="border-b border-white/[0.08] bg-black/40 p-4 md:border-b-0 md:border-r">
                <div className="relative mx-auto aspect-[9/16] w-full max-w-[260px] overflow-hidden rounded-xl border border-white/10 bg-black">
                  {clip.videoUrl ? (
                    <video
                      key={clip.videoUrl}
                      src={clip.videoUrl}
                      poster={cover ?? undefined}
                      controls
                      autoPlay
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center p-4 text-center text-xs text-muted-foreground">
                      The rendered clip is not ready yet.
                    </div>
                  )}
                </div>
                <div className="mt-3 flex gap-2">
                  <a
                    href={`/api/clips/${clip.id}/download`}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white text-xs font-semibold text-black hover:opacity-90"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download MP4
                  </a>
                  <a
                    href={`/api/clips/${clip.id}/download?kind=thumb&variant=${clip.selectedThumbnail}`}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Cover
                  </a>
                </div>
              </div>

              <div className="space-y-5 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="brand">
                      <Sparkles className="h-2.5 w-2.5" />
                      {Math.round(clip.viralityScore)} · {scoreGrade(clip.viralityScore)}
                    </Badge>
                    <Badge variant="outline">{style?.name} captions</Badge>
                    <Badge variant="secondary">{preset?.label}</Badge>
                  </div>
                  <p className="mt-3 text-sm font-semibold leading-6">{clip.hookLine || clip.title}</p>
                  <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{clip.reasoning}</p>
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    Five-axis breakdown
                  </p>
                  <ScoreBars scores={clip.scores} />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      <Captions className="h-3 w-3" /> Transcript
                    </p>
                    <button
                      type="button"
                      onClick={onCopy}
                      className="inline-flex items-center gap-1 text-[11px] text-fuchsia-200 hover:text-fuchsia-100"
                    >
                      <Copy className="h-3 w-3" /> Copy caption
                    </button>
                  </div>
                  <p className="mt-2 max-h-36 overflow-y-auto rounded-xl border border-white/[0.07] bg-black/25 p-3 text-xs leading-6 text-muted-foreground">
                    {clip.transcriptText || "No transcript text for this clip."}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      <CalendarClock className="h-3 w-3" /> Suggested slot
                    </p>
                    <p className="mt-1.5 text-xs font-medium">
                      {posting ? `${posting.day} · ${posting.time}` : "—"}
                    </p>
                    <p className="mt-1 text-[10px] leading-4 text-muted-foreground">{posting?.note}</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Export settings
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <select
                        value={clip.captionStyle}
                        onChange={(event) => onUpdate({ captionStyle: event.target.value })}
                        className="h-8 rounded-lg border border-white/10 bg-white/[0.04] px-2 text-[11px] outline-none focus:border-fuchsia-400/50"
                        aria-label="Caption style in preview"
                      >
                        {CAPTION_STYLES.map((option) => (
                          <option key={option.id} value={option.id} className="bg-[#111116]">
                            {option.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={clip.exportPreset}
                        onChange={(event) => onUpdate({ exportPreset: event.target.value })}
                        className="h-8 rounded-lg border border-white/10 bg-white/[0.04] px-2 text-[11px] outline-none focus:border-fuchsia-400/50"
                        aria-label="Export preset in preview"
                      >
                        {EXPORT_PRESETS.map((option) => (
                          <option key={option.id} value={option.id} className="bg-[#111116]">
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
                      Changing either setting queues a re-render and keeps the same timeline.
                    </p>
                  </div>
                </div>

                {(clip.thumbnailUrls ?? []).length > 0 ? (
                  <div>
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Thumbnail variants
                    </p>
                    <div className="flex gap-2">
                      {(clip.thumbnailUrls ?? []).map((url, index) => (
                        <button
                          key={`${url}-${index}`}
                          type="button"
                          onClick={() => onThumbnail(index)}
                          className={
                            "relative h-24 w-[54px] overflow-hidden rounded-lg border transition-all " +
                            (clip.selectedThumbnail === index
                              ? "border-fuchsia-400/80 ring-1 ring-fuchsia-400/40"
                              : "border-white/10 hover:border-white/25")
                          }
                          aria-label={`Select thumbnail ${index + 1}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
