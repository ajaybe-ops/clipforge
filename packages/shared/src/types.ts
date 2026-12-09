export type ProjectStatus = "draft" | "queued" | "processing" | "ready" | "failed";
export type ClipStatus = "pending" | "rendering" | "ready" | "failed";
export type JobStatus = "queued" | "running" | "succeeded" | "failed";
export type SourceType = "upload" | "youtube";

export type ProjectStage =
  | "created"
  | "uploaded"
  | "transcribing"
  | "transcribed"
  | "detecting"
  | "rendering"
  | "thumbnailing"
  | "done"
  | "failed";

export type CaptionStyleId =
  | "hormozi"
  | "karaoke"
  | "mrbeast"
  | "minimal"
  | "boldbox"
  | "neon"
  | "podcast"
  | "pop"
  | "impact"
  | "clean";

export type ExportPresetId = "tiktok" | "reels" | "shorts" | "linkedin" | "twitter";
export type PlatformId = "tiktok" | "reels" | "shorts" | "linkedin" | "twitter";

export interface ScoreBreakdown {
  hook: number;
  emotion: number;
  quotability: number;
  retention: number;
  shareability: number;
}

export interface ClipScores extends ScoreBreakdown {
  overall: number;
  bestStart?: number;
  bestEnd?: number;
}

export interface ProjectDTO {
  id: string;
  title: string;
  status: ProjectStatus;
  stage: ProjectStage | string;
  progress: number;
  sourceType: SourceType;
  sourceUrl?: string | null;
  sourceKey?: string | null;
  originalFilename?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
  language?: string | null;
  error?: string | null;
  settings?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  readyClips?: number;
  totalClips?: number;
  topScore?: number;
  clips?: ClipDTO[];
}

export interface ClipDTO {
  id: string;
  projectId: string;
  rank: number;
  title: string;
  hookLine: string;
  transcriptText: string;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
  viralityScore: number;
  scores: ClipScores;
  reasoning: string;
  status: ClipStatus;
  videoUrl?: string | null;
  thumbnailUrls?: string[];
  selectedThumbnail?: number;
  thumbnailStats?: Array<{ variant: number; impressions: number; clicks: number }>;
  captionStyle: CaptionStyleId | string;
  exportPreset: ExportPresetId | string;
  renderMs?: number | null;
  error?: string | null;
  createdAt: string;
}

export interface JobDTO {
  id: string;
  projectId: string;
  clipId?: string | null;
  type: string;
  status: JobStatus;
  progress: number;
  message?: string | null;
  error?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineEventDTO {
  id: number;
  projectId: string;
  clipId?: string | null;
  type: string;
  message?: string | null;
  payload?: Record<string, unknown>;
  createdAt: string;
}

export interface ProjectSnapshot {
  project: ProjectDTO;
  clips: ClipDTO[];
  jobs: JobDTO[];
  events: PipelineEventDTO[];
}

export interface CaptionStylePreset {
  id: CaptionStyleId;
  name: string;
  description: string;
  accent: string;
  swatch: string;
}

export interface ExportPreset {
  id: ExportPresetId;
  platform: PlatformId;
  label: string;
  width: number;
  height: number;
  maxSeconds: number;
  /** Safe zones as a fraction of the frame (0-1). */
  safeZone: { top: number; bottom: number; left: number; right: number };
}

export interface UploadTarget {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
  key: string;
  expiresIn: number;
}

export interface CreateProjectResponse {
  project: ProjectDTO;
  upload?: UploadTarget;
}
