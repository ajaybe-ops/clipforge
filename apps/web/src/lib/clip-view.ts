import type { ClipDTO, ProjectDTO, ProjectStatus } from "@clipforge/shared";

export type StepState = "done" | "active" | "pending" | "failed";

export interface PipelineStep {
  id: string;
  label: string;
  hint: string;
}

export const PIPELINE_STEPS: PipelineStep[] = [
  { id: "transcribe", label: "Transcribe", hint: "faster-whisper large-v3" },
  { id: "detect", label: "Find moments", hint: "five-axis scoring" },
  { id: "render", label: "Render 9:16", hint: "FFmpeg + karaoke captions" },
  { id: "thumbnail", label: "Thumbnails", hint: "three variants per clip" },
  { id: "ready", label: "Ready", hint: "download or publish" },
];

const STAGE_ORDER = [
  "created",
  "uploaded",
  "queued",
  "transcribing",
  "transcribed",
  "detecting",
  "rendering",
  "thumbnailing",
  "done",
];

/** -1 for unknown stages so the UI can still render something sensible. */
export function stageRank(stage: string | null | undefined): number {
  if (!stage) return -1;
  // Older failed rows overwrote the real stage with "failed". Without a
  // better signal, fail the first step rather than pretending the pipeline
  // reached rendering.
  if (stage === "failed") return STAGE_ORDER.indexOf("created");
  return STAGE_ORDER.indexOf(stage);
}

/** Map the worker's fine-grained stage onto the five macro steps in the UI. */
export function stepState(stage: string, status: ProjectStatus | string, index: number): StepState {
  if (status === "failed") {
    const failedAt = Math.max(0, Math.min(PIPELINE_STEPS.length - 1, macroIndex(stage)));
    if (index < failedAt) return "done";
    if (index === failedAt) return "failed";
    return "pending";
  }
  if (status === "ready" || stage === "done") return "done";
  if (status === "draft") return "pending";

  const current = macroIndex(stage);
  if (index < current) return "done";
  if (index === current) return "active";
  return "pending";
}

export function macroIndex(stage: string): number {
  const rank = stageRank(stage);
  if (rank < STAGE_ORDER.indexOf("transcribed")) return 0;
  if (rank < STAGE_ORDER.indexOf("rendering")) return 1;
  if (rank < STAGE_ORDER.indexOf("thumbnailing")) return 2;
  if (rank < STAGE_ORDER.indexOf("done")) return 3;
  return 4;
}

export function projectStatusLabel(status: ProjectStatus | string): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "queued":
      return "Queued";
    case "processing":
      return "Processing";
    case "ready":
      return "Ready";
    case "failed":
      return "Failed";
    default:
      return status;
  }
}

export function projectStatusVariant(
  status: ProjectStatus | string,
): "default" | "secondary" | "success" | "warning" | "danger" {
  switch (status) {
    case "ready":
      return "success";
    case "failed":
      return "danger";
    case "processing":
    case "queued":
      return "warning";
    case "draft":
      return "secondary";
    default:
      return "default";
  }
}

export function clipStatusLabel(status: ClipDTO["status"] | string): string {
  switch (status) {
    case "ready":
      return "Ready";
    case "rendering":
      return "Rendering";
    case "pending":
      return "Queued";
    case "failed":
      return "Failed";
    default:
      return status;
  }
}

export function scoreGrade(score: number): string {
  if (score >= 90) return "Exceptional";
  if (score >= 80) return "Strong";
  if (score >= 70) return "Promising";
  if (score >= 60) return "Worth editing";
  return "Experimental";
}

export function scoreRingClass(score: number): string {
  if (score >= 80) return "border-orange-400/50 bg-orange-500/15 text-orange-200";
  if (score >= 60) return "border-amber-300/40 bg-amber-400/10 text-amber-200";
  return "border-sky-300/30 bg-sky-400/10 text-sky-200";
}

export function clipCountCopy(project: ProjectDTO): string {
  const total = project.totalClips ?? 0;
  const ready = project.readyClips ?? 0;
  if (total === 0) return "Waiting for candidates";
  if (ready === total) return `${ready} clips ready`;
  return `${ready} of ${total} ready`;
}

export function progressCopy(project: ProjectDTO): string {
  if (project.status === "draft") return "Not started";
  if (project.status === "failed") return "Pipeline failed";
  if (project.status === "ready") return "All clips finished";
  if (project.status === "queued") return "Waiting for a worker";
  return project.stage.replaceAll("_", " ");
}

export function displayedProgress(project: ProjectDTO): number {
  if (project.status === "ready") return 100;
  return Math.max(0, Math.min(100, Math.round(project.progress)));
}

export function coverThumbnail(clip: ClipDTO): string | null {
  const list = clip.thumbnailUrls ?? [];
  if (list.length === 0) return null;
  return list[clip.selectedThumbnail ?? 0] ?? list[0] ?? null;
}

export function thumbnailCtr(impressions: number, clicks: number): string {
  if (!impressions) return "0%";
  return `${Math.round((clicks / impressions) * 100)}%`;
}

export function clipShareUrl(projectId: string, clipId: string): string {
  return `/projects/${projectId}#clip-${clipId}`;
}
