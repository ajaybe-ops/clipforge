import { createWriteStream } from "node:fs";
import { mkdir, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { NextRequest, NextResponse } from "next/server";
import { MAX_UPLOAD_BYTES } from "@clipforge/shared";
import { isLocalStorage, localStoragePath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Local-mode upload endpoint. The browser PUTs the raw file here and it lands
 * in `.dev/storage/<key>`, mirroring what MinIO would receive in Docker mode.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: { key: string[] } },
) {
  if (!isLocalStorage) {
    return NextResponse.json(
      { error: "Local uploads are disabled; this deployment uses object storage." },
      { status: 404 },
    );
  }

  const key = params.key.join("/");
  if (!key || key.split("/").includes("..")) {
    return NextResponse.json({ error: "Invalid upload key" }, { status: 400 });
  }

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File is larger than the 2 GB limit." },
      { status: 413 },
    );
  }
  if (!request.body) {
    return NextResponse.json({ error: "Missing request body" }, { status: 400 });
  }

  let target: string;
  try {
    target = localStoragePath(key);
  } catch {
    return NextResponse.json({ error: "Invalid upload key" }, { status: 400 });
  }

  await mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.part-${process.pid}-${Date.now()}`;

  try {
    await pipeline(
      Readable.fromWeb(request.body as Parameters<typeof Readable.fromWeb>[0]),
      createWriteStream(temp),
    );
    await rename(temp, target);
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    return NextResponse.json(
      {
        error: "Could not store the upload",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }

  const info = await stat(target);
  return NextResponse.json({ ok: true, key, size: info.size }, { status: 201 });
}
