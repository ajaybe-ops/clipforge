import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  MAX_UPLOAD_BYTES,
  isSupportedVideoFile,
  youtubeVideoId,
} from "@clipforge/shared";
import { query, queryOne } from "@/lib/db";
import { listProjects } from "@/lib/queries";
import { type ProjectRow, mapProject } from "@/lib/serialize";
import { presignedPut, projectObjectKey } from "@/lib/storage";
import { jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_USER_ID =
  process.env.DEFAULT_USER_ID ?? "00000000-0000-0000-0000-000000000001";

async function ensureUser() {
  await query(
    `INSERT INTO users (id, display_name, is_guest)
     VALUES ($1, 'Guest Creator', true)
     ON CONFLICT (id) DO NOTHING`,
    [DEFAULT_USER_ID],
  );
}

export async function GET() {
  try {
    const projects = await listProjects();
    return NextResponse.json({ projects });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          "Could not reach Postgres. Run `pnpm dev:local` (local, no Docker) or start the Compose stack with `docker compose --env-file .env -f infra/docker-compose.yml up -d postgres`, then apply the migrations.",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON body");
  }

  const sourceType = body.sourceType === "youtube" ? "youtube" : "upload";
  const rawTitle = typeof body.title === "string" ? body.title.trim() : "";

  try {
    await ensureUser();

    if (sourceType === "youtube") {
      const sourceUrl = typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";
      if (!sourceUrl || !youtubeVideoId(sourceUrl)) {
        return jsonError("Paste a valid YouTube, Shorts, or youtu.be URL.");
      }
      const title = (rawTitle || "YouTube import").slice(0, 180);
      const project = await queryOne<ProjectRow>(
        `INSERT INTO projects
          (user_id, title, source_type, source_url, status, stage, progress, settings)
         VALUES ($1, $2, 'youtube', $3, 'draft', 'created', 0, '{}'::jsonb)
         RETURNING *`,
        [DEFAULT_USER_ID, title, sourceUrl],
      );
      return NextResponse.json({ project: mapProject(project!) }, { status: 201 });
    }

    const filename = typeof body.filename === "string" ? body.filename : "upload.mp4";
    const contentType = typeof body.contentType === "string" ? body.contentType : "video/mp4";
    const size = Number(body.size ?? 0);
    if (!isSupportedVideoFile(filename)) {
      return jsonError("Supported formats: MP4, MOV, MKV, M4V, WebM, AVI.");
    }
    if (!Number.isFinite(size) || size <= 0) {
      return jsonError("Missing file size.");
    }
    if (size > MAX_UPLOAD_BYTES) {
      return jsonError("File is larger than 2 GB. Trim it or use a YouTube URL.");
    }

    const projectId = randomUUID();
    const key = projectObjectKey(projectId, filename);
    const title = (rawTitle || filename.replace(/\.[^.]+$/, "")).slice(0, 180);
    const project = await queryOne<ProjectRow>(
      `INSERT INTO projects
        (id, user_id, title, source_type, source_key, original_filename, mime_type, size_bytes,
         status, stage, progress, settings)
       VALUES ($1, $2, $3, 'upload', $4, $5, $6, $7, 'draft', 'created', 0, '{}'::jsonb)
       RETURNING *`,
      [projectId, DEFAULT_USER_ID, title, key, filename, contentType, size],
    );
    const uploadUrl = await presignedPut(key, contentType);
    return NextResponse.json(
      {
        project: mapProject(project!),
        upload: {
          url: uploadUrl,
          method: "PUT" as const,
          headers: { "Content-Type": contentType },
          key,
          expiresIn: 900,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "Could not create the project. Is Postgres running and migrated?",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 503 },
    );
  }
}
