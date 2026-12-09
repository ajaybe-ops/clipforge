import type { ClipDTO, ClipScores, JobDTO, PipelineEventDTO, ProjectDTO } from "@clipforge/shared";
import { objectUrl } from "./storage";

export interface ProjectRow extends Record<string, unknown> {
  id: string;
  title: string;
  status: string;
  stage: string;
  progress: number;
  source_type: string;
  source_url?: string | null;
  source_key?: string | null;
  original_filename?: string | null;
  mime_type?: string | null;
  size_bytes?: number | string | null;
  duration_seconds?: number | null;
  width?: number | null;
  height?: number | null;
  language?: string | null;
  error?: string | null;
  settings?: Record<string, unknown>;
  created_at: string | Date;
  updated_at: string | Date;
  ready_clips?: number | string;
  total_clips?: number | string;
  top_score?: number | string;
}

export interface ClipRow extends Record<string, unknown> {
  id: string;
  project_id: string;
  rank: number;
  title: string;
  hook_line: string;
  transcript_text: string;
  start_seconds: number;
  end_seconds: number;
  duration_seconds: number;
  virality_score: number;
  scores: ClipScores | null;
  reasoning: string;
  status: string;
  render_key: string | null;
  thumbnail_keys: string[] | null;
  selected_thumbnail: number;
  caption_style: string;
  export_preset: string;
  render_ms: number | null;
  error: string | null;
  created_at: string | Date;
}

export interface ThumbnailStatRow extends Record<string, unknown> {
  clip_id: string;
  variant: number;
  impressions: number;
  clicks: number;
}

export function mapProject(row: ProjectRow): ProjectDTO {
  return {
    id: row.id,
    title: row.title,
    status: row.status as ProjectDTO["status"],
    stage: row.stage,
    progress: Number(row.progress ?? 0),
    sourceType: row.source_type as ProjectDTO["sourceType"],
    sourceUrl: row.source_url ?? null,
    sourceKey: row.source_key ?? null,
    originalFilename: row.original_filename ?? null,
    mimeType: row.mime_type ?? null,
    sizeBytes: row.size_bytes != null ? Number(row.size_bytes) : null,
    durationSeconds: row.duration_seconds ?? null,
    width: row.width ?? null,
    height: row.height ?? null,
    language: row.language ?? null,
    error: row.error ?? null,
    settings: row.settings ?? {},
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    readyClips: row.ready_clips != null ? Number(row.ready_clips) : undefined,
    totalClips: row.total_clips != null ? Number(row.total_clips) : undefined,
    topScore: row.top_score != null ? Number(row.top_score) : undefined,
  };
}

export async function mapClip(
  row: ClipRow,
  stats: ThumbnailStatRow[] = [],
): Promise<ClipDTO> {
  const thumbnailKeys = Array.isArray(row.thumbnail_keys) ? row.thumbnail_keys : [];
  const [videoUrl, thumbnailUrls] = await Promise.all([
    row.render_key ? objectUrl(row.render_key).catch(() => null) : Promise.resolve(null),
    Promise.all(
      thumbnailKeys.map((key) => objectUrl(key).catch(() => null)),
    ).then((urls) => urls.filter((url): url is string => Boolean(url))),
  ]);

  const scores = (row.scores ?? {}) as ClipScores;
  return {
    id: row.id,
    projectId: row.project_id,
    rank: row.rank,
    title: row.title,
    hookLine: row.hook_line,
    transcriptText: row.transcript_text,
    startSeconds: Number(row.start_seconds),
    endSeconds: Number(row.end_seconds),
    durationSeconds: Number(row.duration_seconds),
    viralityScore: Number(row.virality_score),
    scores: {
      hook: Number(scores.hook ?? 0),
      emotion: Number(scores.emotion ?? 0),
      quotability: Number(scores.quotability ?? 0),
      retention: Number(scores.retention ?? 0),
      shareability: Number(scores.shareability ?? 0),
      overall: Number(scores.overall ?? row.virality_score ?? 0),
    },
    reasoning: row.reasoning,
    status: row.status as ClipDTO["status"],
    videoUrl,
    thumbnailUrls,
    selectedThumbnail: Number(row.selected_thumbnail ?? 0),
    thumbnailStats: stats
      .filter((item) => item.clip_id === row.id)
      .map((item) => ({
        variant: Number(item.variant),
        impressions: Number(item.impressions),
        clicks: Number(item.clicks),
      })),
    captionStyle: row.caption_style,
    exportPreset: row.export_preset,
    renderMs: row.render_ms ?? null,
    error: row.error,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function mapJob(row: Record<string, unknown>): JobDTO {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    clipId: row.clip_id ? String(row.clip_id) : null,
    type: String(row.type),
    status: String(row.status) as JobDTO["status"],
    progress: Number(row.progress ?? 0),
    message: row.message ? String(row.message) : null,
    error: row.error ? String(row.error) : null,
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

export function mapEvent(row: Record<string, unknown>): PipelineEventDTO {
  return {
    id: Number(row.id),
    projectId: String(row.project_id),
    clipId: row.clip_id ? String(row.clip_id) : null,
    type: String(row.type),
    message: row.message ? String(row.message) : null,
    payload: (row.payload as Record<string, unknown>) ?? {},
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}
