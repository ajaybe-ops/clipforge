import { NextRequest, NextResponse } from "next/server";
import { getClipRow } from "@/lib/queries";
import { isLocalStorage, presignedGet } from "@/lib/storage";
import { isUuid, jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  if (!isUuid(params.id)) return jsonError("Invalid clip id", 400);
  const clip = await getClipRow(params.id);
  if (!clip) return jsonError("Clip not found", 404);

  const kind = request.nextUrl.searchParams.get("kind") ?? "video";
  let key: string | null = null;
  let filename = `${slug(clip.title) || "clip"}.mp4`;

  if (kind === "thumb") {
    const index = Math.max(
      0,
      Math.min(
        (clip.thumbnail_keys?.length ?? 1) - 1,
        Number(request.nextUrl.searchParams.get("variant") ?? clip.selected_thumbnail ?? 0),
      ),
    );
    key = clip.thumbnail_keys?.[index] ?? null;
    filename = `${slug(clip.title) || "clip"}-thumb-${index + 1}.jpg`;
  } else {
    key = clip.render_key;
  }

  if (!key) return jsonError("This asset is not ready yet", 404);
  try {
    const url = await presignedGet(key, 3600, filename);
    // Local mode returns a path relative to this app; redirects need absolute.
    return NextResponse.redirect(
      isLocalStorage ? new URL(url, request.nextUrl.origin) : url,
      307,
    );
  } catch (error) {
    return NextResponse.json(
      { error: "Could not sign download URL", detail: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
