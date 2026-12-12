"use client";

/**
 * JobView — "The Bay".
 *
 * Intent: three zones, like an edit suite. Top is the reel being scanned;
 * middle is the log written like a film script; bottom is the instrument
 * readout. Nothing here is mock data: snapshots arrive over SSE, so the
 * playhead, the percentages and the log are the worker's real state. When
 * the job finishes, the room hands you the cuts instead of celebrating.
 */

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, RotateCcw } from "lucide-react";
import {
  formatBytes,
  formatDuration,
  type PipelineEventDTO,
  type ProjectSnapshot,
} from "@clipforge/shared";
import { cn } from "@/lib/utils";
import { macroIndex } from "@/lib/clip-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BayLog,
  type BayLogEntry,
} from "@/components/pipeline/bay-log";
import { ReelTimeline } from "@/components/pipeline/reel-timeline";
import { StageIndicator } from "@/components/pipeline/stage-indicator";

const STAGE_NAMES = ["Transcribing", "Detecting moments", "Reframing", "Captioning", "Exporting"];

function wallClock(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "--:--";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function toneFor(type: string): BayLogEntry["tone"] {
  if (type.includes("failed") || type.includes("error")) return "danger";
  if (type.includes("ready")) return "success";
  if (type.includes("detected")) return "accent";
  return "default";
}

function eventEntry(event: PipelineEventDTO): BayLogEntry {
  return {
    id: `e-${event.id}`,
    time: wallClock(event.createdAt),
    message: event.message ?? event.type,
    tone: toneFor(event.type),
  };
}

function statusTone(status: string): "neutral" | "success" | "danger" {
  if (status === "ready") return "success";
  if (status === "failed") return "danger";
  return "neutral";
}

function sourceLine(snapshot: ProjectSnapshot) {
  const { project } = snapshot;
  const bits: string[] = [];
  bits.push(project.sourceType === "youtube" ? "YouTube source" : project.originalFilename ?? "Uploaded file");
  if (project.durationSeconds) bits.push(formatDuration(project.durationSeconds));
  if (project.sizeBytes) bits.push(formatBytes(project.sizeBytes));
  if (project.width && project.height) bits.push(`${project.width}×${project.height}`);
  return bits.join(" · ");
}

export function JobView({ initial }: { initial: ProjectSnapshot }) {
  const [snapshot, setSnapshot] = React.useState<ProjectSnapshot>(initial);
  const [connected, setConnected] = React.useState(false);
  const [entries, setEntries] = React.useState<BayLogEntry[]>([]);
  // `null` until the client mounts: deriving elapsed time during SSR would
  // render a different second than the browser and break hydration.
  const [now, setNow] = React.useState<number | null>(null);
  const [retrying, setRetrying] = React.useState(false);
  const [retryError, setRetryError] = React.useState<string | null>(null);
  const reduced = useReducedMotion();

  const seenEvents = React.useRef<Set<number>>(new Set());
  const lastBucket = React.useRef(-1);
  const projectId = initial.project.id;

  /* Live snapshots. */
  React.useEffect(() => {
    const source = new EventSource(`/api/projects/${projectId}/events`);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.addEventListener("snapshot", (event) => {
      try {
        const next = JSON.parse((event as MessageEvent<string>).data) as ProjectSnapshot;
        setSnapshot(next);
        setConnected(true);
      } catch {
        // Ignore malformed frames; EventSource reconnects on its own.
      }
    });
    return () => source.close();
  }, [projectId]);

  /* Turn events + real progress buckets into bay lines. */
  React.useEffect(() => {
    const appended: BayLogEntry[] = [];
    for (const event of snapshot.events) {
      if (seenEvents.current.has(event.id)) continue;
      seenEvents.current.add(event.id);
      appended.push(eventEntry(event));
    }

    const { project } = snapshot;
    const bucket = Math.floor(project.progress / 10) * 10;
    if (
      project.status === "processing" &&
      bucket >= 10 &&
      bucket <= 90 &&
      bucket > lastBucket.current
    ) {
      lastBucket.current = bucket;
      appended.push({
        id: `p-${bucket}-${project.stage}`,
        time: wallClock(new Date()),
        message: `${(STAGE_NAMES[macroIndex(project.stage)] ?? "Working").toLowerCase()} ${bucket}%`,
      });
    }

    if (appended.length > 0) {
      setEntries((current) => [...current, ...appended].slice(-40));
    }
  }, [snapshot]);

  /* Tick the ETA readout once a second; the first tick also starts the clock. */
  React.useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  /* A first line so the bay is never an empty black rectangle. */
  React.useEffect(() => {
    if (snapshot.events.length > 0) return;
    setEntries((current) => {
      if (current.length > 0) return current;
      return [
        {
          id: "boot",
          time: wallClock(new Date()),
          message:
            snapshot.project.status === "draft"
              ? "Waiting for a start command"
              : "Waiting for the worker to pick this up",
        },
      ];
    });
  }, [snapshot.events.length, snapshot.project.status]);

  const { project, clips } = snapshot;
  const isReady = project.status === "ready";
  const isFailed = project.status === "failed";
  const isDraft = project.status === "draft";
  const isLive = project.status === "processing" || project.status === "queued";
  const stageIndex = isReady ? 4 : macroIndex(project.stage);
  const progress = isReady ? 100 : project.progress;

  const createdMs = new Date(project.createdAt).getTime();
  const elapsed =
    Number.isFinite(createdMs) && now !== null ? Math.max(0, (now - createdMs) / 1000) : 0;
  const etaSeconds =
    isLive && progress >= 8 && elapsed > 8
      ? Math.max(0, (elapsed * (100 - progress)) / progress)
      : null;

  const markers = clips
    .filter((clip) => Number.isFinite(clip.startSeconds))
    .map((clip) => ({
      id: clip.id,
      at: clip.startSeconds,
      score: clip.viralityScore,
      label: `${clip.title} · ${clip.viralityScore}`,
    }));

  const duration =
    project.durationSeconds ??
    (clips.length > 0 ? Math.max(...clips.map((clip) => clip.endSeconds)) : 0);

  const readyClips = project.readyClips ?? clips.filter((clip) => clip.status === "ready").length;
  const topScore =
    project.topScore ?? (clips.length > 0 ? Math.max(...clips.map((clip) => clip.viralityScore)) : 0);

  const previewClips = clips
    .filter((clip) => clip.status === "ready" && clip.thumbnailUrls?.length)
    .slice(0, 5);

  async function retry() {
    setRetrying(true);
    setRetryError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/start`, { method: "POST" });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "The worker did not accept the job.");
      }
      lastBucket.current = -1;
      setEntries((current) => [
        ...current,
        {
          id: `retry-${Date.now()}`,
          time: wallClock(new Date()),
          message: "Re-queued by hand",
          tone: "accent",
        },
      ]);
    } catch (caught) {
      setRetryError(caught instanceof Error ? caught.message : "Retry failed.");
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] pb-24">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-grid-faint bg-grid opacity-50 [mask-image:radial-gradient(ellipse_70%_55%_at_50%_0%,black_10%,transparent_80%)]"
      />

      <div className="relative mx-auto w-full max-w-content px-5 pt-8 sm:px-6 sm:pt-10">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              href="/new"
              className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary transition-colors hover:text-ink"
            >
              ← New reel
            </Link>
            <h1 className="mt-3 max-w-[24ch] font-serif text-[clamp(24px,3.4vw,32px)] leading-[1.1] tracking-[-0.02em] text-ink">
              {project.title}
            </h1>
            <p className="mt-2 font-mono text-[11px] leading-5 text-ink-tertiary">
              {sourceLine(snapshot)}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <Badge variant={statusTone(project.status)}>
              {project.status === "processing"
                ? "Processing"
                : project.status === "queued"
                  ? "Queued"
                  : project.status}
            </Badge>
            <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-ink-tertiary">
              <span
                aria-hidden
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  connected ? "bg-success" : "bg-score-low",
                  connected && isLive && !reduced ? "animate-pulse-soft" : undefined,
                )}
              />
              {connected ? "live" : "reconnecting"}
            </span>
          </div>
        </div>

        {/* ZONE 1 — the reel */}
        <div className="mt-8 rounded-lg border border-line bg-panel/60 p-4 sm:p-5">
          <ReelTimeline
            durationSeconds={duration}
            progress={progress}
            markers={markers}
            title={isLive ? "Source reel · scanning" : "Source reel"}
          />
        </div>

        {/* ZONE 2 — the bay */}
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <BayLog entries={entries} maxVisible={9} />

          <aside className="rounded-lg border border-line bg-panel/60 p-4" aria-label="Job facts">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
              Readout
            </p>
            <dl className="mt-3 space-y-2.5 font-mono text-[11px]">
              {[
                { label: "Stage", value: `${stageIndex + 1} / 5 · ${STAGE_NAMES[stageIndex]}` },
                { label: "Progress", value: `${Math.round(progress)}%` },
                { label: "Clips", value: `${readyClips} ready · ${clips.length} cut` },
                { label: "Top score", value: topScore ? String(Math.round(topScore)) : "—" },
                {
                  label: "Elapsed",
                  value: isLive && elapsed > 0 ? formatDuration(elapsed) : "—",
                },
              ].map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-tertiary">{row.label}</dt>
                  <dd className="text-right tabular-nums text-ink-secondary">{row.value}</dd>
                </div>
              ))}
            </dl>

            {project.error ? (
              <p className="mt-4 border-t border-line pt-3 font-mono text-[10px] leading-4 text-danger">
                {project.error}
              </p>
            ) : null}
          </aside>
        </div>

        {/* Below the bay — the handoff */}
        <div className="mt-8">
          {isLive ? (
            <div className="rounded-lg border border-line bg-panel/40 px-5 py-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
                Working
              </p>
              <p className="mt-2 max-w-[62ch] text-[13px] leading-6 text-ink-secondary">
                Large videos take a few minutes on CPU. The reel above fills as the
                worker moves through the stages; you can leave this tab and come back.
              </p>
            </div>
          ) : null}

          {isDraft ? (
            <div className="rounded-lg border border-line bg-panel/40 px-5 py-6">
              <h2 className="font-serif text-2xl leading-tight tracking-[-0.02em] text-ink">
                This reel hasn&rsquo;t started.
              </h2>
              <p className="mt-2 max-w-[54ch] text-[13px] leading-6 text-ink-secondary">
                The upload may have finished without the worker accepting the job.
                Queue it again — nothing is re-uploaded.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <Button onClick={retry} loading={retrying}>
                  <RotateCcw className="h-4 w-4" />
                  Start processing
                </Button>
              </div>
            </div>
          ) : null}

          {isFailed ? (
            <div className="rounded-lg border border-danger/30 bg-danger/[0.04] px-5 py-6">
              <h2 className="font-serif text-2xl leading-tight tracking-[-0.02em] text-ink">
                This one didn&rsquo;t make it.
              </h2>
              <p className="mt-2 font-mono text-[11px] leading-5 text-danger">
                {project.error ?? "The worker reported a failure without a message."}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button onClick={retry} loading={retrying}>
                  <RotateCcw className="h-4 w-4" />
                  Retry
                </Button>
                <Link
                  href={`/projects/${project.id}`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line-strong px-4 text-sm font-medium text-ink transition-colors hover:border-ink-tertiary hover:bg-panel"
                >
                  View the full log
                </Link>
              </div>
              {retryError ? (
                <p role="alert" className="mt-3 text-[11px] text-danger">
                  {retryError}
                </p>
              ) : null}
            </div>
          ) : null}

          {isReady ? (
            <motion.div
              initial={reduced ? undefined : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-lg border border-line bg-panel/60 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
                    The handoff
                  </p>
                  <h2 className="mt-2 font-serif text-[clamp(26px,4vw,34px)] leading-[1.05] tracking-[-0.02em] text-ink">
                    {readyClips} cuts, ready to post.
                  </h2>
                  <p className="mt-2 font-mono text-[11px] text-ink-tertiary">
                    Top score {Math.round(topScore)} · vertical 9:16 · captions burned in
                  </p>
                </div>
                <Link
                  href={`/jobs/${project.id}/results`}
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors duration-micro hover:bg-accent-hover"
                >
                  Open the cuts
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {previewClips.length > 0 ? (
                <ul className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {previewClips.map((clip) => (
                    <li key={clip.id}>
                      <Link
                        href={`/jobs/${project.id}/results`}
                        className="group block overflow-hidden rounded-frame border border-line bg-inset"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={clip.thumbnailUrls![0]}
                          alt={clip.title}
                          loading="lazy"
                          className="aspect-[9/16] w-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </motion.div>
          ) : null}
        </div>

        {clips.length === 0 && isReady ? (
          <p className="mt-6 font-mono text-[11px] leading-5 text-ink-tertiary">
            Nothing to cut. Try a video longer than two minutes.
          </p>
        ) : null}
      </div>

      <StageIndicator
        stageIndex={isReady ? 4 : stageIndex}
        progress={progress}
        etaSeconds={etaSeconds}
        status={isReady ? "done" : isFailed ? "failed" : isLive ? "running" : "idle"}
      />
    </div>
  );
}
