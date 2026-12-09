import { unstable_noStore as noStore } from "next/cache";
import type { ProjectSnapshot } from "@clipforge/shared";
import { query, queryOne } from "./db";
import {
  type ClipRow,
  type ProjectRow,
  type ThumbnailStatRow,
  mapClip,
  mapEvent,
  mapJob,
  mapProject,
} from "./serialize";

const PROJECT_COLUMNS = `
  p.id, p.title, p.status, p.stage, p.progress, p.source_type, p.source_url, p.source_key,
  p.original_filename, p.mime_type, p.size_bytes, p.duration_seconds, p.width, p.height,
  p.language, p.error, p.settings, p.created_at, p.updated_at
`;

export async function listProjects(limit = 24) {
  noStore();
  const rows = await query<ProjectRow & { ready_clips: string; total_clips: string; top_score: string }>(
    `SELECT id, title, status, stage, progress, source_type, duration_seconds,
            created_at, updated_at,
            ready_clips, total_clips, top_score
     FROM project_summaries
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit],
  );
  return rows.map(mapProject);
}

export async function getProjectSnapshot(projectId: string): Promise<ProjectSnapshot | null> {
  noStore();
  const projectRow = await queryOne<ProjectRow>(
    `SELECT ${PROJECT_COLUMNS} FROM projects p WHERE p.id = $1`,
    [projectId],
  );
  if (!projectRow) return null;

  const [clipRows, jobRows, eventRows, statRows] = await Promise.all([
    query<ClipRow>(
      `SELECT * FROM clips WHERE project_id = $1 ORDER BY rank ASC`,
      [projectId],
    ),
    query<Record<string, unknown>>(
      `SELECT * FROM jobs WHERE project_id = $1 ORDER BY created_at DESC LIMIT 40`,
      [projectId],
    ),
    query<Record<string, unknown>>(
      `SELECT * FROM events WHERE project_id = $1 ORDER BY id DESC LIMIT 80`,
      [projectId],
    ),
    query<ThumbnailStatRow>(
      `SELECT t.clip_id, t.variant, t.impressions, t.clicks
       FROM thumbnails t
       JOIN clips c ON c.id = t.clip_id
       WHERE c.project_id = $1`,
      [projectId],
    ),
  ]);

  const clips = await Promise.all(clipRows.map((row) => mapClip(row, statRows)));
  const ready = clips.filter((clip) => clip.status === "ready").length;

  return {
    project: {
      ...mapProject(projectRow),
      readyClips: ready,
      totalClips: clips.length,
      topScore: clips.reduce((top, clip) => Math.max(top, clip.viralityScore), 0),
    },
    clips,
    jobs: jobRows.map(mapJob),
    events: eventRows.map(mapEvent),
  };
}

export async function getClipRow(clipId: string): Promise<ClipRow | null> {
  noStore();
  return queryOne<ClipRow>(`SELECT * FROM clips WHERE id = $1`, [clipId]);
}

export async function getProjectRow(projectId: string): Promise<ProjectRow | null> {
  noStore();
  return queryOne<ProjectRow>(
    `SELECT ${PROJECT_COLUMNS} FROM projects p WHERE p.id = $1`,
    [projectId],
  );
}
