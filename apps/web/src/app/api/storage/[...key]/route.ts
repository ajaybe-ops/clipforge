import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { isLocalStorage, localStoragePath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIME: Record<string, string> = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".avi": "video/x-msvideo",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ass": "text/plain; charset=utf-8",
  ".srt": "text/plain; charset=utf-8",
};

function contentType(key: string): string {
  return MIME[path.extname(key).toLowerCase()] ?? "application/octet-stream";
}

function safeFilename(value: string): string {
  return value.replace(/["\r\n\\]/g, "").slice(0, 180) || "download";
}

/**
 * Local-mode download/stream endpoint. Supports HTTP Range so the browser can
 * scrub the rendered clips, exactly like the MinIO presigned URLs do.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { key: string[] } },
) {
  if (!isLocalStorage) {
    return NextResponse.json(
      { error: "Local storage is disabled; this deployment uses object storage." },
      { status: 404 },
    );
  }

  const key = params.key.join("/");
  let filePath: string;
  try {
    filePath = localStoragePath(key);
  } catch {
    return NextResponse.json({ error: "Invalid storage key" }, { status: 400 });
  }

  let info;
  try {
    info = await stat(filePath);
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
  if (!info.isFile()) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const headers = new Headers({
    "Content-Type": contentType(key),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=0, must-revalidate",
  });

  const download = request.nextUrl.searchParams.get("download");
  if (download) {
    headers.set("Content-Disposition", `attachment; filename="${safeFilename(download)}"`);
  }

  const range = request.headers.get("range");
  const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (match) {
    const rawStart = match[1];
    const rawEnd = match[2];
    let start: number;
    let end: number;
    if (!rawStart && rawEnd) {
      // Suffix range: last N bytes.
      const suffix = Number(rawEnd);
      start = Math.max(0, info.size - suffix);
      end = info.size - 1;
    } else {
      start = Number(rawStart || 0);
      end = rawEnd ? Number(rawEnd) : info.size - 1;
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= info.size) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${info.size}` },
      });
    }
    end = Math.min(end, info.size - 1);
    headers.set("Content-Range", `bytes ${start}-${end}/${info.size}`);
    headers.set("Content-Length", String(end - start + 1));
    const stream = createReadStream(filePath, { start, end });
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers,
    });
  }

  headers.set("Content-Length", String(info.size));
  const stream = createReadStream(filePath);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers,
  });
}
