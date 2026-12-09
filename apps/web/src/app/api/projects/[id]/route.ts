import { NextRequest, NextResponse } from "next/server";
import { getProjectSnapshot } from "@/lib/queries";
import { query } from "@/lib/db";
import { isUuid, jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  if (!isUuid(params.id)) return jsonError("Invalid project id", 400);
  try {
    const snapshot = await getProjectSnapshot(params.id);
    if (!snapshot) return jsonError("Project not found", 404);
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Database unavailable", detail: error instanceof Error ? error.message : String(error) },
      { status: 503 },
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  if (!isUuid(params.id)) return jsonError("Invalid project id", 400);
  try {
    await query(`DELETE FROM projects WHERE id = $1`, [params.id]);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Could not delete project", detail: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
