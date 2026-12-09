import { NextRequest, NextResponse } from "next/server";
import { CAPTION_STYLE_IDS, EXPORT_PRESETS } from "@clipforge/shared";
import { query, queryOne } from "@/lib/db";
import { getClipRow } from "@/lib/queries";
import { type ClipRow, type ThumbnailStatRow, mapClip } from "@/lib/serialize";
import { WorkerError, triggerClipRender } from "@/lib/worker";
import { isUuid, jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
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

  const existing = await getClipRow(params.id);
  if (!existing) return jsonError("Clip not found", 404);

  const captionStyle =
    typeof body.captionStyle === "string" &&
    (CAPTION_STYLE_IDS as string[]).includes(body.captionStyle)
      ? body.captionStyle
      : existing.caption_style;
  const exportPreset =
    typeof body.exportPreset === "string" &&
    EXPORT_PRESETS.some((preset) => preset.id === body.exportPreset)
      ? body.exportPreset
      : existing.export_preset;
  const selectedThumbnail =
    typeof body.selectedThumbnail === "number" &&
    body.selectedThumbnail >= 0 &&
    body.selectedThumbnail <= 2
      ? body.selectedThumbnail
      : existing.selected_thumbnail;

  const needsRender =
    captionStyle !== existing.caption_style || exportPreset !== existing.export_preset;

  const updated = await queryOne<ClipRow>(
    `UPDATE clips
     SET caption_style = $2, export_preset = $3, selected_thumbnail = $4,
         status = CASE WHEN $5 THEN 'pending' ELSE status END, error = NULL
     WHERE id = $1
     RETURNING *`,
    [params.id, captionStyle, exportPreset, selectedThumbnail, needsRender],
  );

  let warning: string | null = null;
  if (needsRender) {
    try {
      await triggerClipRender(params.id, captionStyle, exportPreset);
    } catch (error) {
      warning =
        error instanceof WorkerError
          ? error.message
          : "Settings saved, but the re-render could not be queued.";
    }
  }

  const stats = await query<ThumbnailStatRow>(
    `SELECT clip_id, variant, impressions, clicks FROM thumbnails WHERE clip_id = $1`,
    [params.id],
  );
  return NextResponse.json({
    clip: await mapClip(updated!, stats),
    warning,
  });
}
