"use client";

/**
 * ResultsView — the money screen.
 *
 * Intent: the clips are the only bright thing in the room. A three-column
 * proofing grid, a score chip on every frame, five score strokes under each
 * title so "why this clip" never needs a click. The sheet exists for the
 * longer defense, the thumbnail modal for the frame choice, and the export
 * modal for the last mile. Actions shown are actions that exist.
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, ExternalLink, RotateCcw, Settings2 } from "lucide-react";
import {
  formatDuration,
  type ClipDTO,
  type ProjectSnapshot,
} from "@clipforge/shared";
import { copyText } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { ClipCard } from "@/components/clips/clip-card";
import { WhyThisClipSheet } from "@/components/clips/why-this-clip-sheet";
import { ThumbnailStudio } from "@/components/clips/thumbnail-studio";
import { ExportModal } from "./export-modal";

function startDownload(url: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.rel = "noopener";
  anchor.download = "";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function ResultsView({ initial }: { initial: ProjectSnapshot }) {
  const router = useRouter();
  const toast = useToast();

  const [snapshot, setSnapshot] = React.useState<ProjectSnapshot>(initial);
  const [sheetId, setSheetId] = React.useState<string | null>(null);
  const [thumbId, setThumbId] = React.useState<string | null>(null);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportSingle, setExportSingle] = React.useState<ClipDTO | null>(null);
  const [patching, setPatching] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);
  const projectId = initial.project.id;

  React.useEffect(() => {
    const source = new EventSource(`/api/projects/${projectId}/events`);
    source.addEventListener("snapshot", (event) => {
      try {
        setSnapshot(JSON.parse((event as MessageEvent<string>).data) as ProjectSnapshot);
      } catch {
        // Ignore malformed frames.
      }
    });
    return () => source.close();
  }, [projectId]);

  const { project } = snapshot;
  const clips = React.useMemo(
    () => [...snapshot.clips].sort((a, b) => a.rank - b.rank),
    [snapshot.clips],
  );
  const readyClips = clips.filter((clip) => clip.status === "ready");
  const sheetClip = clips.find((clip) => clip.id === sheetId) ?? null;
  const thumbClip = clips.find((clip) => clip.id === thumbId) ?? null;
  const isFailed = project.status === "failed";
  const isLive = project.status === "processing" || project.status === "queued";

  function downloadClip(clip: ClipDTO) {
    if (clip.status !== "ready") {
      toast("That cut is still rendering.", "default");
      return;
    }
    startDownload(`/api/clips/${clip.id}/download?kind=video`);
    toast(`Downloading “${clip.title}”`, "success");
  }

  async function copyCaption(clip: ClipDTO) {
    const text = clip.transcriptText?.trim() || clip.hookLine || clip.title;
    const ok = await copyText(text);
    toast(ok ? "Caption copied to the clipboard." : "Could not reach the clipboard.", ok ? "success" : "danger");
  }

  async function selectThumbnail(clip: ClipDTO, index: number) {
    setSnapshot((current) => ({
      ...current,
      clips: current.clips.map((item) =>
        item.id === clip.id ? { ...item, selectedThumbnail: index } : item,
      ),
    }));
    setPatching(true);
    try {
      const response = await fetch(`/api/clips/${clip.id}/thumbnail-ab`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variant: index, event: "click" }),
      });
      if (!response.ok) throw new Error("Could not save the thumbnail choice.");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save the thumbnail choice.", "danger");
      router.refresh();
    } finally {
      setPatching(false);
    }
  }

  async function retry() {
    setRetrying(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/start`, { method: "POST" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error ?? "The worker did not accept the job.");
      }
      toast("Re-queued. The bay will update live.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Retry failed.", "danger");
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] pb-24">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[320px] bg-grid-faint bg-grid opacity-40 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black_10%,transparent_80%)]"
      />

      <div className="relative mx-auto w-full max-w-content px-5 pt-8 sm:px-6 sm:pt-10">
        <Link
          href={`/jobs/${projectId}`}
          className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary transition-colors hover:text-ink"
        >
          ← Back to the bay
        </Link>

        {/* Header bar */}
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div className="min-w-0">
            <h1 className="max-w-[28ch] font-serif text-[clamp(24px,3.4vw,32px)] leading-[1.1] tracking-[-0.02em] text-ink">
              {project.title}
            </h1>
            <p className="mt-1.5 font-mono text-[11px] leading-5 text-ink-tertiary">
              {formatDuration(project.durationSeconds)} ·{" "}
              {readyClips.length} ready of {clips.length} cuts
              {project.topScore ? ` · top ${Math.round(project.topScore)}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              icon={Download}
              label="Export all clips"
              shortcut="E"
              onClick={() => {
                setExportSingle(null);
                setExportOpen(true);
              }}
              disabled={readyClips.length === 0}
            />
            <IconButton
              icon={Settings2}
              label="Advanced settings"
              onClick={() => router.push(`/projects/${projectId}`)}
            />
          </div>
        </div>

        {isLive ? (
          <div className="mt-5 flex items-center gap-2.5 rounded-md border border-line bg-panel/60 px-3.5 py-2.5">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse-soft" />
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-secondary">
              Still cutting · {Math.round(project.progress)}%
            </p>
            <Link
              href={`/jobs/${projectId}`}
              className="ml-auto font-mono text-[10px] uppercase tracking-[0.1em] text-ink-tertiary transition-colors hover:text-ink"
            >
              Watch the bay
            </Link>
          </div>
        ) : null}

        {/* Failed / empty states */}
        {isFailed ? (
          <div className="mt-10 rounded-lg border border-danger/30 bg-danger/[0.04] px-5 py-6">
            <h2 className="font-serif text-2xl leading-tight tracking-[-0.02em] text-ink">
              This one didn&rsquo;t make it.
            </h2>
            <p className="mt-2 font-mono text-[11px] leading-5 text-danger">
              {project.error ?? "The worker reported a failure without a message."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={retry} loading={retrying}>
                <RotateCcw className="h-4 w-4" />
                Retry
              </Button>
              <Link
                href={`/projects/${projectId}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line-strong px-4 text-sm font-medium text-ink transition-colors hover:border-ink-tertiary hover:bg-panel"
              >
                <ExternalLink className="h-4 w-4" />
                View the full log
              </Link>
            </div>
          </div>
        ) : clips.length === 0 ? (
          <div className="mt-16 flex flex-col items-center text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-tertiary">
              No cuts
            </p>
            <h2 className="mt-3 font-serif text-[clamp(28px,4vw,40px)] leading-tight tracking-[-0.02em] text-ink">
              Nothing to cut.
            </h2>
            <p className="mt-3 max-w-[42ch] text-[13px] leading-6 text-ink-secondary">
              Try a video longer than two minutes. Short reels rarely contain a
              standalone moment worth lifting.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <Link
                href="/new"
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent-hover"
              >
                Load another reel
              </Link>
              <Link
                href={`/jobs/${projectId}`}
                className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-tertiary transition-colors hover:text-ink"
              >
                Open the bay
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6">
            <div className="flex items-baseline justify-between gap-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-tertiary">
                Cuts · ranked by virality
              </p>
              <Badge variant="neutral">{clips.length} on the reel</Badge>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
              {clips.map((clip, index) => (
                <ClipCard
                  key={clip.id}
                  clip={clip}
                  index={index}
                  onOpen={(item) => setSheetId(item.id)}
                  onDownload={downloadClip}
                  onCopyCaption={copyCaption}
                  onChooseThumbnail={(item) => setThumbId(item.id)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <WhyThisClipSheet
        clip={sheetClip}
        open={Boolean(sheetClip)}
        onClose={() => setSheetId(null)}
        onDownload={downloadClip}
      />

      <Modal
        open={Boolean(thumbClip)}
        onClose={() => setThumbId(null)}
        title="Choose a thumbnail."
        description="Three frames from this cut. The choice is saved to the clip."
        width="760px"
      >
        {thumbClip ? (
          <ThumbnailStudio
            variants={thumbClip.thumbnailUrls ?? []}
            selected={thumbClip.selectedThumbnail ?? 0}
            title={thumbClip.title}
            stats={thumbClip.thumbnailStats}
            onSelect={(index) => void selectThumbnail(thumbClip, index)}
            onDownload={() =>
              startDownload(
                `/api/clips/${thumbClip.id}/download?kind=thumb&variant=${
                  thumbClip.selectedThumbnail ?? 0
                }`,
              )
            }
            busy={patching}
          />
        ) : null}
      </Modal>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        clips={clips}
        single={exportSingle}
        onExport={(batch) =>
          batch.forEach((clip) =>
            startDownload(`/api/clips/${clip.id}/download?kind=video`),
          )
        }
      />
    </div>
  );
}
