import { NextRequest, NextResponse } from "next/server";
import { getProjectRow } from "@/lib/queries";
import { query } from "@/lib/db";
import { objectExists } from "@/lib/storage";
import { WorkerError, triggerProcess } from "@/lib/worker";
import { isUuid, jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  if (!isUuid(params.id)) return jsonError("Invalid project id", 400);

  let project;
  try {
    project = await getProjectRow(params.id);
  } catch (error) {
    return NextResponse.json(
      { error: "Database unavailable", detail: error instanceof Error ? error.message : String(error) },
      { status: 503 },
    );
  }
  if (!project) return jsonError("Project not found", 404);
  if (project.status === "processing" || project.status === "queued") {
    return jsonError("This project is already in the queue.", 409);
  }
  if (project.source_type === "upload" && project.source_key) {
    const exists = await objectExists(project.source_key);
    if (!exists) {
      return jsonError("Upload has not finished reaching object storage yet. Retry in a moment.", 409);
    }
  }

  try {
    await triggerProcess(params.id);
  } catch (error) {
    if (error instanceof WorkerError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to queue job" },
      { status: 500 },
    );
  }

  await query(
    `UPDATE projects SET status = 'queued', stage = 'queued', progress = 0, error = NULL WHERE id = $1`,
    [params.id],
  );
  return NextResponse.json({ queued: true });
}
