"use client";

/**
 * ClipCard — the money card.
 *
 * Intent: content is the star. A 9:16 frame fills the top; chrome is a
 * score chip and four hairline actions that fade in on hover. Below the
 * frame, three fixed lines: serif title, mono meta, five score strokes.
 * Clicking the card opens "Why this clip?"; clicking the frame previews.
 */

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Copy, Download, Images, Volume2 } from "lucide-react";
import type { ClipDTO } from "@clipforge/shared";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ViralityBadge } from "./virality-badge";
import { ScoreBreakdown } from "./score-breakdown";

export interface ClipCardProps {
  clip: ClipDTO;
  index?: number;
  onOpen?: (clip: ClipDTO) => void;
  onDownload?: (clip: ClipDTO) => void;
  onCopyCaption?: (clip: ClipDTO) => void;
  onChooseThumbnail?: (clip: ClipDTO) => void;
  className?: string;
}

function clock(totalSeconds: number) {
  const safe = Math.max(0, Math.round(totalSeconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function ClipCard({
  clip,
  index = 0,
  onOpen,
  onDownload,
  onCopyCaption,
  onChooseThumbnail,
  className,
}: ClipCardProps) {
  const reduced = useReducedMotion();
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [hovering, setHovering] = React.useState(false);
  const [scrub, setScrub] = React.useState(0);
  const thumbnail =
    clip.thumbnailUrls?.[clip.selectedThumbnail ?? 0] ?? clip.thumbnailUrls?.[0] ?? null;

  const actions = [
    { key: "download", label: "Download clip", icon: Download, run: onDownload },
    { key: "copy", label: "Copy caption", icon: Copy, run: onCopyCaption },
    ...((clip.thumbnailUrls?.length ?? 0) > 1
      ? [{ key: "thumbs", label: "Choose thumbnail", icon: Images, run: onChooseThumbnail }]
      : []),
  ].filter((action) => Boolean(action.run));

  const play = () => {
    if (reduced) return;
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    void video.play().catch(() => undefined);
  };

  const pause = () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
    setScrub(0);
  };

  return (
    <motion.article
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduced
          ? { duration: 0 }
          : { duration: 0.42, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }
      }
      className={cn("group", className)}
    >
      <div
        className="relative aspect-[9/16] w-full overflow-hidden rounded-frame border border-line bg-inset"
        onMouseEnter={() => {
          setHovering(true);
          play();
        }}
        onMouseLeave={() => {
          setHovering(false);
          pause();
        }}
      >
        {clip.videoUrl ? (
          <video
            ref={videoRef}
            src={clip.videoUrl}
            poster={thumbnail ?? undefined}
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={clip.title}
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              if (video.duration > 0) setScrub((video.currentTime / video.duration) * 100);
            }}
            className="h-full w-full object-cover"
          />
        ) : thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnail}
            alt={clip.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="grid h-full place-items-center px-4 text-center">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-tertiary">
              {clip.status === "rendering" ? "Rendering…" : "Frame pending"}
            </p>
          </div>
        )}

        {/* Readability scrims only on hover. */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25 transition-opacity duration-standard",
            hovering ? "opacity-100" : "opacity-0",
          )}
        />

        <div className="absolute left-2.5 top-2.5">
          <Badge variant="neutral" className="border-white/15 bg-black/60 text-white/80">
            {clip.status === "ready" ? "READY" : clip.status === "failed" ? "FAILED" : "RENDERING"}
          </Badge>
        </div>

        <div className="absolute right-2.5 top-2.5">
          <ViralityBadge score={clip.viralityScore} size="md" />
        </div>

        <div
          className={cn(
            "absolute right-2.5 top-14 z-20 flex flex-col gap-1.5 transition-opacity duration-standard",
            hovering
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
          )}
        >
          {actions.map((action, actionIndex) => (
            <motion.button
              key={action.key}
              type="button"
              aria-label={action.label}
              title={action.label}
              onClick={(event) => {
                event.stopPropagation();
                action.run?.(clip);
              }}
              initial={false}
              animate={hovering ? { opacity: 1, x: 0 } : { opacity: 1, x: 8 }}
              transition={{ delay: hovering ? actionIndex * 0.04 : 0, duration: 0.16 }}
              className="grid h-7 w-7 place-items-center rounded-[4px] border border-white/15 bg-black/60 text-white/75 transition-colors hover:border-white/35 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <action.icon className="h-3.5 w-3.5" />
            </motion.button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onOpen?.(clip)}
          aria-label={`Open why we picked ${clip.title}`}
          className="absolute inset-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-white/15">
          <div
            className={cn("h-full bg-accent transition-[width] duration-150", hovering ? "opacity-100" : "opacity-0")}
            style={{ width: `${scrub}%` }}
          />
        </div>

        {clip.videoUrl && hovering ? (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-white/70">
            <Volume2 className="h-2.5 w-2.5" /> muted preview
          </span>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => onOpen?.(clip)}
        className="mt-2.5 block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <p className="truncate font-serif text-[15px] leading-5 tracking-[-0.01em] text-ink">
          {clip.title}
        </p>
        <p className="mt-0.5 truncate font-mono text-[11px] leading-4 text-ink-tertiary">
          {clock(clip.startSeconds)}–{clock(clip.endSeconds)} · {clip.transcriptText}
        </p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <ScoreBreakdown scores={clip.scores} />
          <span className="font-mono text-[10px] tabular-nums text-ink-tertiary">
            {Math.round(clip.durationSeconds)}s
          </span>
        </div>
      </button>
    </motion.article>
  );
}
