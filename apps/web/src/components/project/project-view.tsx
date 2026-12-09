"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  CircleAlert,
  Clapperboard,
  Copy,
  Loader2,
  Radio,
  RefreshCw,
  Scissors,
  Trash2,
  Youtube,
} from "lucide-react";
import type { ClipDTO, ProjectSnapshot } from "@clipforge/shared";
import { formatDuration, formatBytes } from "@clipforge/shared";
import { Badge, Button, Progress } from "@clipforge/ui";
import { ClipCard } from "@/components/project/clip-card";
import { PipelineStatus } from "@/components/project/pipeline-status";
import { PreviewModal } from "@/components/project/preview-modal";
import {
  clipCountCopy,
  displayedProgress,
  projectStatusLabel,
  projectStatusVariant,
} from "@/lib/clip-view";
import { copyText } from "@/lib/utils";

interface ProjectViewProps {
  initialSnapshot: ProjectSnapshot;
}

function clock(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(11, 19);
}

function captionText(clip: ClipDTO): string {
  const hook = clip.hookLine?.trim();
  const body = clip.transcriptText?.trim();
  if (hook && body) return `${hook}\n\n${body}`;
  return body || hook || clip.title;
}

export function ProjectView({ initialSnapshot }: ProjectViewProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<ProjectSnapshot>(initialSnapshot);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [busyClip, setBusyClip] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "info" | "error"; message: string } | null>(null);

  const project = snapshot.project;
  const clips = snapshot.clips;
  const previewClip = useMemo(
    () => clips.find((clip) => clip.id === previewId) ?? null,
    [clips, previewId],
  );

  useEffect(() => {
    const source = new EventSource(`/api/projects/${project.id}/events`);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.addEventListener("snapshot", (event) => {
      try {
        const next = JSON.parse((event as MessageEvent<string>).data) as ProjectSnapshot;
        setSnapshot(next);
      } catch {
        // Ignore malformed frames; EventSource keeps reconnecting.
      }
    });
    return () => source.close();
  }, [project.id]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function startProject() {
    setBusyAction("start");
    setNotice(null);
    try {
      const response = await fetch(`/api/projects/${project.id}/start`, { method: "POST" });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; queued?: boolean };
      if (!response.ok) throw new Error(payload.error ?? "Could not queue the project.");
      setNotice({ tone: "info", message: "Queued. The worker will pick it up shortly." });
    } catch (caught) {
      setNotice({
        tone: "error",
        message: caught instanceof Error ? caught.message : "Could not queue the project.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteProject() {
    if (!window.confirm("Delete this project and every clip, thumbnail and event attached to it?")) {
      return;
    }
    setBusyAction("delete");
    try {
      const response = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete the project.");
      router.push("/studio");
    } catch (caught) {
      setNotice({
        tone: "error",
        message: caught instanceof Error ? caught.message : "Could not delete the project.",
      });
      setBusyAction(null);
    }
  }

  async function updateClip(
    clipId: string,
    patch: Partial<Pick<ClipDTO, "captionStyle" | "exportPreset" | "selectedThumbnail">>,
  ) {
    const rerenders = "captionStyle" in patch || "exportPreset" in patch;
    setBusyClip(clipId);
    setNotice(null);
    setSnapshot((previous) => ({
      ...previous,
      clips: previous.clips.map((clip) =>
        clip.id === clipId
          ? { ...clip, ...patch, status: rerenders ? "pending" : clip.status }
          : clip,
      ),
    }));
    try {
      const response = await fetch(`/api/clips/${clipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        clip?: ClipDTO;
        warning?: string | null;
        error?: string;
      };
      if (!response.ok || !payload.clip) {
        throw new Error(payload.error ?? "Could not save the clip settings.");
      }
      setSnapshot((previous) => ({
        ...previous,
        clips: previous.clips.map((clip) => (clip.id === clipId ? payload.clip! : clip)),
      }));
      if (payload.warning) setNotice({ tone: "error", message: payload.warning });
      else if (rerenders) setNotice({ tone: "info", message: "Re-render queued with the new style." });
    } catch (caught) {
      setNotice({
        tone: "error",
        message: caught instanceof Error ? caught.message : "Could not save the clip settings.",
      });
    } finally {
      setBusyClip(null);
    }
  }

  async function pickThumbnail(clipId: string, variant: number) {
    setBusyClip(clipId);
    try {
      const response = await fetch(`/api/clips/${clipId}/thumbnail-ab`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variant, event: "click" }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        stats?: Array<{ variant: number; impressions: number; clicks: number }>;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error ?? "Could not record the thumbnail choice.");
      setSnapshot((previous) => ({
        ...previous,
        clips: previous.clips.map((clip) =>
          clip.id === clipId
            ? {
                ...clip,
                selectedThumbnail: variant,
                thumbnailStats: payload.stats ?? clip.thumbnailStats,
              }
            : clip,
        ),
      }));
    } catch (caught) {
      setNotice({
        tone: "error",
        message: caught instanceof Error ? caught.message : "Could not record the thumbnail choice.",
      });
    } finally {
      setBusyClip(null);
    }
  }

  async function copyCaption(clip: ClipDTO) {
    const ok = await copyText(captionText(clip));
    setNotice({
      tone: ok ? "info" : "error",
      message: ok ? "Caption copied. Paste it into your scheduler." : "Clipboard access was blocked.",
    });
  }

  const events = snapshot.events.slice(0, 12);

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[320px] grid-bg opacity-50" />

      <div className="relative mx-auto w-full max-w-7xl px-5 pb-20 pt-8 sm:px-8">
        <Link
          href="/studio"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to studio
        </Link>

        <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={projectStatusVariant(project.status)}>
                {projectStatusLabel(project.status)}
              </Badge>
              <Badge variant="outline">
                {project.sourceType === "youtube" ? (
                  <>
                    <Youtube className="h-2.5 w-2.5 text-red-300" /> YouTube
                  </>
                ) : (
                  <>
                    <Clapperboard className="h-2.5 w-2.5" /> Upload
                  </>
                )}
              </Badge>
              {project.durationSeconds ? (
                <Badge variant="secondary">{formatDuration(project.durationSeconds)}</Badge>
              ) : null}
              {project.width && project.height ? (
                <Badge variant="secondary">
                  {project.width}×{project.height}
                </Badge>
              ) : null}
              {project.language ? <Badge variant="secondary">{project.language}</Badge> : null}
              {project.status === "queued" || project.status === "processing" ? (
                <span
                  className={
                    connected
                      ? "inline-flex items-center gap-1 text-[10px] text-emerald-300"
                      : "inline-flex items-center gap-1 text-[10px] text-muted-foreground"
                  }
                >
                  <Radio className={`h-2.5 w-2.5 ${connected ? "animate-pulse" : ""}`} />
                  {connected === true ? "live" : connected === false ? "reconnecting" : "connecting"}
                </span>
              ) : null}
            </div>

            <h1 className="mt-3 max-w-3xl text-2xl font-semibold tracking-tight sm:text-4xl">
              {project.title}
            </h1>
            <p className="mt-2 text-xs text-muted-foreground">
              {clipCountCopy(project)}
              {project.topScore ? ` · top score ${Math.round(project.topScore)}` : ""} ·{" "}
              {project.sizeBytes ? `${formatBytes(project.sizeBytes)} source · ` : ""}
              created {clock(project.createdAt)} UTC
            </p>
            {project.sourceUrl ? (
              <a
                href={project.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[11px] text-fuchsia-200/80 hover:text-fuchsia-100"
              >
                <Youtube className="h-3 w-3" /> {project.sourceUrl}
              </a>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {(project.status === "failed" ||
              project.status === "draft" ||
              (project.status === "ready" && clips.length === 0)) && (
              <Button
                variant="brand"
                onClick={startProject}
                disabled={busyAction === "start"}
              >
                {busyAction === "start" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Scissors className="h-4 w-4" />
                )}
                {project.status === "failed" ? "Retry pipeline" : "Start processing"}
              </Button>
            )}
            {project.status === "ready" ? (
              <Button variant="outline" onClick={startProject} disabled={busyAction === "start"}>
                <RefreshCw className={`h-4 w-4 ${busyAction === "start" ? "animate-spin" : ""}`} />
                Re-run
              </Button>
            ) : null}
            <Button
              variant="ghost"
              onClick={deleteProject}
              disabled={busyAction === "delete"}
              className="text-muted-foreground hover:text-red-300"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          </div>
        </div>

        {notice ? (
          <div
            role={notice.tone === "error" ? "alert" : "status"}
            aria-live={notice.tone === "error" ? "assertive" : "polite"}
            className={
              notice.tone === "error"
                ? "mt-5 flex items-start justify-between gap-3 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-4 py-3 text-xs text-red-100"
                : "mt-5 flex items-start justify-between gap-3 rounded-xl border border-fuchsia-400/25 bg-fuchsia-500/[0.08] px-4 py-3 text-xs text-fuchsia-100"
            }
          >
            <span className="flex items-start gap-2">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {notice.message}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="shrink-0 text-[10px] opacity-70 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              dismiss
            </button>
          </div>
        ) : null}

        {project.error ? (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-400/25 bg-red-500/[0.07] p-4 text-xs leading-5 text-red-100">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            <div>
              <p className="font-medium">The last run failed</p>
              <p className="mt-1 font-mono text-[10px] text-red-200/70">{project.error}</p>
            </div>
          </div>
        ) : null}

        <div className="mt-6">
          <PipelineStatus project={project} />
        </div>

        {clips.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-white/[0.1] bg-white/[0.015] px-6 py-16 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
              {project.status === "processing" || project.status === "queued" ? (
                <Loader2 className="h-5 w-5 animate-spin text-fuchsia-300" />
              ) : (
                <Scissors className="h-5 w-5 text-muted-foreground" />
              )}
            </span>
            <p className="mt-4 text-sm font-medium">
              {project.status === "processing" || project.status === "queued"
                ? "Transcribing and scoring your video"
                : project.status === "failed"
                  ? "No clips survived the last run"
                  : "Nothing has been forged yet"}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-muted-foreground">
              {project.status === "processing" || project.status === "queued"
                ? "Large videos take a few minutes on CPU. Events below update as each stage finishes."
                : project.status === "failed"
                  ? "Open the worker logs for the failing stage, fix the cause, then retry. Heuristic scoring works without Ollama."
                  : "Start the pipeline and the worker will fill this page with scored, captioned clips."}
            </p>
            {project.status === "processing" || project.status === "queued" ? (
              <Progress
                value={displayedProgress(project)}
                className="mx-auto mt-6 h-1.5 max-w-xs"
              />
            ) : (
              <Button variant="brand" className="mt-5" onClick={startProject} disabled={busyAction === "start"}>
                <Scissors className="h-4 w-4" />
                Start processing
              </Button>
            )}
          </div>
        ) : (
          <section className="mt-7">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Your clips</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Ranked by the weighted five-axis score. Swap styles, presets and covers without
                  leaving the page.
                </p>
              </div>
              <Badge variant="outline">{clips.length} candidates</Badge>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {clips.map((clip) => (
                <ClipCard
                  key={clip.id}
                  clip={clip}
                  busy={busyClip === clip.id}
                  onPreview={() => setPreviewId(clip.id)}
                  onUpdate={(patch) => void updateClip(clip.id, patch)}
                  onThumbnail={(variant) => void pickThumbnail(clip.id, variant)}
                  onCopy={() => void copyCaption(clip)}
                />
              ))}
            </div>
          </section>
        )}

        <details className="group mt-8 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-medium [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 text-muted-foreground" />
              Pipeline activity
              <span className="text-[10px] font-normal text-muted-foreground">
                {snapshot.events.length} events · {snapshot.jobs.length} jobs
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-white/[0.06] px-4 py-3">
            {events.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No events yet. The worker writes here as it moves through the pipeline.
              </p>
            ) : (
              <ul className="space-y-2">
                {events.map((event) => (
                  <li key={event.id} className="flex items-start gap-3 text-[11px]">
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground/60">
                      {clock(event.createdAt)}
                    </span>
                    <span className="shrink-0 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] text-fuchsia-200/80">
                      {event.type}
                    </span>
                    <span className="min-w-0 flex-1 text-muted-foreground">
                      {event.message ?? "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>

        <p className="mt-6 flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <Copy className="h-3 w-3" />
          Copy caption uses the hook line plus the full clip transcript.
        </p>
      </div>

      <PreviewModal
        clip={previewClip}
        projectTitle={project.title}
        onClose={() => setPreviewId(null)}
        onCopy={() => previewClip && void copyCaption(previewClip)}
        onUpdate={(patch) => previewClip && void updateClip(previewClip.id, patch)}
        onThumbnail={(variant) => previewClip && void pickThumbnail(previewClip.id, variant)}
      />
    </div>
  );
}
