import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getClipRow } from "@/lib/queries";
import { isUuid, jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  if (!isUuid(params.id)) return jsonError("Invalid clip id", 400);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON body");
  }

  const variant = Number(body.variant ?? 0);
  if (!Number.isInteger(variant) || variant < 0 || variant > 2) {
    return jsonError("variant must be 0, 1 or 2");
  }
  const event = body.event === "click" ? "click" : "impression";
  const clip = await getClipRow(params.id);
  if (!clip) return jsonError("Clip not found", 404);

  if (event === "click") {
    await query(
      `UPDATE thumbnails SET clicks = clicks + 1, impressions = impressions + 1
       WHERE clip_id = $1 AND variant = $2`,
      [params.id, variant],
    );
    await query(`UPDATE clips SET selected_thumbnail = $2 WHERE id = $1`, [params.id, variant]);
  } else {
    await query(
      `UPDATE thumbnails SET impressions = impressions + 1
       WHERE clip_id = $1 AND variant = $2`,
      [params.id, variant],
    );
  }

  const stats = await query<{
    variant: number;
    impressions: number;
    clicks: number;
  }>(
    `SELECT variant, impressions, clicks FROM thumbnails WHERE clip_id = $1 ORDER BY variant`,
    [params.id],
  );
  return NextResponse.json({ stats });
}
