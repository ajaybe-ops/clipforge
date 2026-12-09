"use client";

import { useRef } from "react";
import {
  Captions,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Play,
  Sparkles,
} from "lucide-react";
import {
  CAPTION_STYLES,
  EXPORT_PRESETS,
  type ClipDTO,
  formatDuration,
  getCaptionStyle,
  getExportPreset,
} from "@clipforge/shared";
import { Badge } from "@clipforge/ui";
import { ScoreBars } from "@/components/project/score-bars";
import { clipStatusLabel, coverThumbnail, scoreGrade, scoreRingClass } from "@/lib/clip-view";
import { cn } from "@/lib/utils";

interface ClipCardProps {
  clip: ClipDTO;
  busy?: boolean;
  onPreview: () => void;
  onUpdate: (
    patch: Partial<Pick<ClipDTO, "captionStyle" | "exportPreset" | "selectedThumbnail">>,
  ) => void;
  onThumbnail: (variant: number) => void;
  onCopy: () => void;
}

export function ClipCard({
  clip,
  busy,
  onPreview,
  onUpdate,
  onThumbnail,
  onCopy,
}: ClipCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cover = coverThumbnail(clip);
  const style = getCaptionStyle(clip.captionStyle);
  const preset = getExportPreset(clip.exportPreset);
  const ready = clip.status === "ready" && Boolean(clip.videoUrl);
  const working = clip.status === "rendering" || clip.status === "pending";

  return (
    <article
      id={`clip-${clip.id}`}
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-card/70 transition-colors hover:border-white/15",
        busy && "opacity-70",
      )}
    >
      <div
        className="relative aspect-[9/16] overflow-hidden bg-[radial-gradient(circle_at_35%_20%,#3b2a63_0%,#14131a_48%,#070708_100%)]"
        onMouseEnter={() => {
          const video = videoRef.current;
          if (video) void video.play().catch(() => undefined);
        }}
        onMouseLeave={() => {
          const video = videoRef.current;
          if (video) {
            video.pause();
            video.currentTime = 0;
          }
        }}
      >
        {cover ? (
          // Signed MinIO URLs expire; next/image caching and host config would only add friction.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center p-5 text-center">
            <p className="text-lg font-black uppercase leading-tight tracking-tight text-white/85 [text-shadow:0_2px_0_#000]">
              {clip.hookLine || clip.title}
            </p>
          </div>
        )}

        {clip.videoUrl ? (
          <video
            ref={videoRef}
            src={clip.videoUrl}
            poster={cover ?? undefined}
            muted
            loop
            playsInline
            preload="none"
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          />
        ) : null}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/80" />

        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <span className="rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white/85 backdrop-blur">
            #{clip.rank}
          </span>
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[10px] font-bold backdrop-blur",
              scoreRingClass(clip.viralityScore),
            )}
          >
            {Math.round(clip.viralityScore)} · {scoreGrade(clip.viralityScore)}
          </span>
        </div>

        {working ? (
          <div className="absolute inset-0 grid place-items-center bg-black/50 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-2 text-[11px] text-white/80">
              <Loader2 className="h-5 w-5 animate-spin text-fuchsia-300" />
              {clipStatusLabel(clip.status)}…
            </div>
          </div>
        ) : null}

        {clip.status === "failed" ? (
          <div className="absolute inset-0 grid place-items-center bg-black/65 p-4 text-center backdrop-blur-sm">
            <div className="text-[11px] leading-5 text-red-200">
              <p className="font-semibold">Render failed</p>
              <p className="mt-1 text-red-200/70">{clip.error ?? "Check worker logs."}</p>
            </div>
          </div>
        ) : null}

        <div className="pointer-events-none absolute inset-x-3 bottom-3">
          <p className="line-clamp-3 text-sm font-semibold leading-snug text-white drop-shadow">
            {clip.title}
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-[10px] text-white/70">
            <span>{formatDuration(clip.durationSeconds)}</span>
            <span>·</span>
            <span>{preset.label}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onPreview}
          disabled={!ready}
          className="absolute inset-0 grid place-items-center opacity-0 transition-opacity disabled:cursor-not-allowed group-hover:opacity-100"
          aria-label={ready ? `Preview ${clip.title}` : "Preview is not ready yet"}
        >
          <span className="grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-black/55 backdrop-blur transition-transform hover:scale-105">
            <Play className="h-5 w-5 translate-x-0.5 text-white" />
          </span>
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              {clip.hookLine || "Hook line unavailable"}
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground/70">{clip.reasoning}</p>
          </div>
          <Badge
            variant={clip.status === "ready" ? "success" : clip.status === "failed" ? "danger" : "warning"}
            className="shrink-0 text-[9px]"
          >
            {clipStatusLabel(clip.status)}
          </Badge>
        </div>

        <ScoreBars scores={clip.scores} compact />

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <Captions className="h-2.5 w-2.5" /> Captions
            </span>
            <select
              value={clip.captionStyle}
              disabled={busy}
              onChange={(event) => onUpdate({ captionStyle: event.target.value })}
              className="h-8 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 text-[11px] text-foreground outline-none focus:border-fuchsia-400/50"
              aria-label="Caption style"
            >
              {CAPTION_STYLES.map((option) => (
                <option key={option.id} value={option.id} className="bg-[#111116]">
                  {option.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <Sparkles className="h-2.5 w-2.5" /> Preset
            </span>
            <select
              value={clip.exportPreset}
              disabled={busy}
              onChange={(event) => onUpdate({ exportPreset: event.target.value })}
              className="h-8 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 text-[11px] text-foreground outline-none focus:border-fuchsia-400/50"
              aria-label="Export preset"
            >
              {EXPORT_PRESETS.map((option) => (
                <option key={option.id} value={option.id} className="bg-[#111116]">
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <ImageIcon className="h-2.5 w-2.5" /> Cover variants
            </span>
            <span className="text-[9px] text-muted-foreground/70">{style.name} captions</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(clip.thumbnailUrls ?? []).slice(0, 3).map((url, index) => {
              const stat = clip.thumbnailStats?.find((item) => item.variant === index);
              const selected = clip.selectedThumbnail === index;
              return (
                <button
                  key={`${url}-${index}`}
                  type="button"
                  onClick={() => onThumbnail(index)}
                  disabled={busy}
                  className={cn(
                    "group/thumb relative aspect-[9/16] overflow-hidden rounded-md border bg-black/40 transition-all",
                    selected
                      ? "border-fuchsia-400/80 ring-1 ring-fuchsia-400/40"
                      : "border-white/10 hover:border-white/25",
                  )}
                  aria-label={`Use thumbnail variant ${index + 1}`}
                  aria-pressed={selected}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[8px] text-white/80">
                    {String.fromCharCode(65 + index)}
                  </span>
                  {stat ? (
                    <span className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-center text-[8px] text-white/80">
                      {stat.clicks}/{stat.impressions}
                    </span>
                  ) : null}
                </button>
              );
            })}
            {(clip.thumbnailUrls ?? []).length === 0 ? (
              <div className="col-span-3 rounded-md border border-dashed border-white/10 px-2 py-3 text-center text-[10px] text-muted-foreground">
                Thumbnails appear after the render.
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-auto flex items-center gap-1.5 border-t border-white/[0.06] pt-3">
          <button
            type="button"
            onClick={onPreview}
            disabled={!ready}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white text-[11px] font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Play className="h-3 w-3" />
            Preview
          </button>
          <button
            type="button"
            onClick={onCopy}
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Copy caption"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <a
            href={`/api/clips/${clip.id}/download`}
            className={cn(
              "grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-muted-foreground transition-colors hover:text-foreground",
              !ready && "pointer-events-none opacity-40",
            )}
            aria-label="Download clip"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
}
