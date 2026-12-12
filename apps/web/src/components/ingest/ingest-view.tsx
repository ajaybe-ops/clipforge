"use client";

/**
 * IngestView — loading a reel into the projector.
 *
 * Intent: the first tactile moment. One large dashed well, a reel that
 * actually turns, two ways in (file or URL), and a collapse into a film
 * strip the instant a file is chosen. No spinner exists in this product;
 * when an upload is running the strip itself is the progress readout.
 *
 * Everything here is wired to the real API: create → presigned upload →
 * start → /jobs/:id. If a step fails, the copy says which step failed and
 * keeps the draft reachable.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, FileVideo, Link2, RotateCcw, X } from "lucide-react";
import {
  MAX_UPLOAD_BYTES,
  formatBytes,
  isSupportedVideoFile,
  youtubeVideoId,
  type CreateProjectResponse,
} from "@clipforge/shared";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProgressFilmStrip } from "@/components/ui/progress-film-strip";

type Mode = "file" | "youtube";
type Phase = "idle" | "creating" | "uploading" | "starting" | "fetching";

const PHASE_LABEL: Record<Phase, string> = {
  idle: "",
  creating: "Creating the reel",
  uploading: "Uploading",
  starting: "Handing to the worker",
  fetching: "Fetching the source",
};

function Reel({ spinning }: { spinning: boolean }) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden
      className={cn(
        "h-16 w-16 text-ink-tertiary",
        spinning && "animate-reel-spin",
      )}
    >
      <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <circle cx="50" cy="50" r="33" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.3" />
      {[0, 60, 120, 180, 240, 300].map((angle) => {
        const rad = (angle * Math.PI) / 180;
        // Round to 2dp: full float precision differs between the server and
        // browser maths engines, which React reports as a hydration mismatch.
        const cx = Math.round((50 + Math.cos(rad) * 33) * 100) / 100;
        const cy = Math.round((50 + Math.sin(rad) * 33) * 100) / 100;
        return (
          <circle
            key={angle}
            cx={cx}
            cy={cy}
            r="7.5"
            className="fill-void"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.7"
          />
        );
      })}
      <circle cx="50" cy="50" r="6" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
    </svg>
  );
}

export function IngestView() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const xhrRef = React.useRef<XMLHttpRequest | null>(null);

  const [mode, setMode] = React.useState<Mode>("file");
  const [dragging, setDragging] = React.useState(false);
  const [file, setFile] = React.useState<File | null>(null);
  const [youtubeUrl, setYoutubeUrl] = React.useState("");
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [percent, setPercent] = React.useState(0);
  const [loaded, setLoaded] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [draftId, setDraftId] = React.useState<string | null>(null);

  const busy = phase !== "idle";
  const youtubeId = youtubeVideoId(youtubeUrl);
  const spinning = mode === "file" && !busy;

  const reset = React.useCallback(() => {
    xhrRef.current?.abort();
    xhrRef.current = null;
    setFile(null);
    setPhase("idle");
    setPercent(0);
    setLoaded(0);
    setError(null);
    setDraftId(null);
  }, []);

  const pickFile = React.useCallback(
    (next: File | null) => {
      if (!next) return;
      if (!isSupportedVideoFile(next.name)) {
        setError("Supported formats: MP4, MOV, MKV, M4V, WebM, AVI.");
        return;
      }
      if (next.size > MAX_UPLOAD_BYTES) {
        setError(
          `That file is over the ${formatBytes(MAX_UPLOAD_BYTES)} limit. Trim it or paste a YouTube URL.`,
        );
        return;
      }
      setError(null);
      setFile(next);
      void begin(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function uploadWithProgress(
    url: string,
    payload: File,
    headers: Record<string, string>,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;
      xhr.open("PUT", url);
      Object.entries(headers).forEach(([key, value]) => xhr.setRequestHeader(key, value));
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return;
        setLoaded(event.loaded);
        setPercent(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Storage rejected the upload (HTTP ${xhr.status}).`));
      };
      xhr.onerror = () =>
        reject(new Error("Upload failed. Check that the web app and storage are reachable."));
      xhr.onabort = () => reject(new Error("Upload cancelled."));
      xhr.send(payload);
    });
  }

  async function begin(selected: File) {
    setPhase("creating");
    setPercent(4);
    let createdId: string | null = null;
    try {
      const health = (await fetch("/api/health", { cache: "no-store" })
        .then((response) => response.json())
        .catch(() => null)) as { components?: { database?: string } } | null;
      if (health?.components?.database && health.components.database !== "ok") {
        throw new Error(
          "Postgres isn't reachable, so this reel can't be created yet. Start the database, then try again.",
        );
      }

      const createResponse = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: "upload",
          filename: selected.name,
          contentType: selected.type || "video/mp4",
          size: selected.size,
        }),
      });
      const created = (await createResponse.json().catch(() => ({}))) as Partial<CreateProjectResponse> & {
        error?: string;
        detail?: string;
      };
      if (!createResponse.ok || !created.project) {
        const detail = created.detail ? ` (${created.detail})` : "";
        throw new Error(`${created.error ?? "Could not create the project."}${detail}`);
      }
      createdId = created.project.id;
      setDraftId(createdId);

      if (created.upload) {
        setPhase("uploading");
        await uploadWithProgress(
          created.upload.url,
          selected,
          created.upload.headers ?? { "Content-Type": selected.type || "video/mp4" },
        );
        setPercent(100);
      }

      setPhase("starting");
      const startResponse = await fetch(`/api/projects/${createdId}/start`, { method: "POST" });
      const started = (await startResponse.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
      };
      if (!startResponse.ok) {
        const detail = started.detail ? ` (${started.detail})` : "";
        throw new Error(
          `${started.error ?? "The upload finished, but the worker did not accept the job."}${detail}`,
        );
      }

      router.push(`/jobs/${createdId}`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Something went wrong.";
      setPhase("idle");
      setError(
        createdId
          ? `${message} The reel was saved as a draft — open it to retry.`
          : message,
      );
    } finally {
      xhrRef.current = null;
    }
  }

  async function fetchYoutube() {
    if (!youtubeId) {
      setError("Paste a valid YouTube, Shorts, or youtu.be URL.");
      return;
    }
    setError(null);
    setPhase("fetching");
    setPercent(8);
    let createdId: string | null = null;
    try {
      const createResponse = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceType: "youtube", sourceUrl: youtubeUrl.trim() }),
      });
      const created = (await createResponse.json().catch(() => ({}))) as Partial<CreateProjectResponse> & {
        error?: string;
        detail?: string;
      };
      if (!createResponse.ok || !created.project) {
        const detail = created.detail ? ` (${created.detail})` : "";
        throw new Error(`${created.error ?? "Could not create the project."}${detail}`);
      }
      createdId = created.project.id;
      setDraftId(createdId);
      setPercent(36);

      const startResponse = await fetch(`/api/projects/${createdId}/start`, { method: "POST" });
      const started = (await startResponse.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
      };
      if (!startResponse.ok) {
        const detail = started.detail ? ` (${started.detail})` : "";
        throw new Error(
          `${started.error ?? "The worker did not accept the job. Check that it is running."}${detail}`,
        );
      }
      router.push(`/jobs/${createdId}`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Something went wrong.";
      setPhase("idle");
      setError(
        createdId
          ? `${message} The reel was saved as a draft — open it to retry.`
          : message,
      );
    }
  }

  const progress =
    phase === "uploading" ? percent : phase === "creating" ? 6 : phase === "starting" ? 94 : phase === "fetching" ? 48 : 0;

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-grid-faint bg-grid opacity-40 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_40%,black_20%,transparent_78%)]"
      />

      <div className="relative mx-auto flex w-full max-w-content flex-col items-center px-5 pb-24 pt-14 sm:px-6 sm:pt-20">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-tertiary">
          Ingest · bay 01
        </p>
        <h1 className="mt-4 text-center font-serif text-[clamp(30px,4.6vw,44px)] leading-[1.08] tracking-[-0.02em] text-ink">
          Load a reel.
        </h1>
        <p className="mt-3 max-w-[46ch] text-center text-sm leading-6 text-ink-secondary">
          One file in. Ten vertical cuts out. Processing starts as soon as it lands.
        </p>

        <motion.div
          layout={!reduced}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 280, damping: 30 }}
          className="relative mt-10 w-full max-w-dropzone"
        >
          <AnimatePresence mode="wait" initial={false}>
            {busy ? (
              <motion.div
                key="progress"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-lg border border-line-strong bg-panel px-5 py-6 sm:px-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
                      {PHASE_LABEL[phase]}
                    </p>
                    <p className="mt-2 truncate font-serif text-2xl leading-tight tracking-[-0.01em] text-ink">
                      {file?.name ?? (mode === "youtube" ? "YouTube import" : "Source")}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-ink-tertiary">
                      {phase === "uploading" && file
                        ? `${formatBytes(loaded)} / ${formatBytes(file.size)}`
                        : phase === "fetching"
                          ? "Worker is pulling the source"
                          : "Keep this tab open"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={reset}
                    aria-label="Cancel and choose another source"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-line text-ink-tertiary transition-colors hover:border-line-strong hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <ProgressFilmStrip
                  value={phase === "starting" || phase === "creating" ? 96 : progress}
                  segments={24}
                  label="Transfer"
                  showPercent
                  className="mt-5"
                />
                <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-tertiary">
                  {phase === "starting"
                    ? "Pipeline will begin on the worker"
                    : phase === "fetching"
                      ? "Downloading from YouTube"
                      : "Film strip fills as frames land"}
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="dropzone"
                layout={!reduced}
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.995 }}
                animate={{ opacity: 1, scale: dragging ? 1.006 : 1 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                onDragEnter={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={(event) => {
                  if (event.currentTarget.contains(event.relatedTarget as Node)) return;
                  setDragging(false);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  pickFile(event.dataTransfer.files?.[0] ?? null);
                }}
                className={cn(
                  "relative flex min-h-[360px] flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center transition-colors duration-standard",
                  dragging
                    ? "border-accent bg-accent/[0.05] shadow-[0_0_0_1px_rgba(255,77,26,0.2),0_0_60px_-20px_rgba(255,77,26,0.45)]"
                    : "border-line-strong bg-panel/60",
                )}
              >
                <input
                  ref={inputRef}
                  id="ingest-file"
                  type="file"
                  accept="video/mp4,video/quicktime,video/x-matroska,video/webm,video/x-msvideo,.m4v"
                  className="sr-only"
                  onChange={(event) => {
                    pickFile(event.target.files?.[0] ?? null);
                    event.currentTarget.value = "";
                  }}
                />

                <AnimatePresence mode="wait" initial={false}>
                  {mode === "file" ? (
                    <motion.div
                      key="file"
                      initial={reduced ? undefined : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={reduced ? undefined : { opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="flex w-full flex-col items-center"
                    >
                      <div className="opacity-40">
                        <Reel spinning={spinning} />
                      </div>
                      <h2 className="mt-6 font-serif text-[32px] leading-none tracking-[-0.02em] text-ink">
                        Drop a video
                      </h2>
                      <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-tertiary">
                        MP4 · MOV · MKV · 2 hours · {formatBytes(MAX_UPLOAD_BYTES)}
                      </p>

                      <div className="mt-7 flex flex-col items-center gap-2 sm:flex-row">
                        <Button size="lg" onClick={() => inputRef.current?.click()}>
                          Choose file
                        </Button>
                        <Button
                          size="lg"
                          variant="secondary"
                          onClick={() => {
                            setMode("youtube");
                            setError(null);
                          }}
                        >
                          Paste YouTube URL
                        </Button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="youtube"
                      initial={reduced ? undefined : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="w-full max-w-[520px]"
                    >
                      <div className="mx-auto mb-6 h-0.5 w-10 bg-line-strong" aria-hidden />
                      <h2 className="font-serif text-[32px] leading-none tracking-[-0.02em] text-ink">
                        Paste a link
                      </h2>
                      <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-tertiary">
                        YouTube · Shorts · youtu.be
                      </p>

                      <form
                        className="mt-6 flex flex-col gap-2 sm:flex-row"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void fetchYoutube();
                        }}
                      >
                        <Input
                          aria-label="YouTube URL"
                          value={youtubeUrl}
                          onChange={(event) => {
                            setYoutubeUrl(event.target.value);
                            setError(null);
                          }}
                          placeholder="https://www.youtube.com/watch?v=…"
                          leading={<Link2 className="h-4 w-4" />}
                          mono
                          autoFocus
                          className="h-11"
                        />
                        <Button type="submit" size="lg" disabled={!youtubeId} className="shrink-0">
                          Fetch
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </form>

                      <button
                        type="button"
                        onClick={() => {
                          setMode("file");
                          setError(null);
                        }}
                        className="mt-5 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-tertiary transition-colors hover:text-ink"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Back to a file
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {error ? (
          <div
            role="alert"
            className="mt-4 w-full max-w-dropzone rounded-md border border-danger/35 bg-danger/[0.06] px-4 py-3"
          >
            <p className="text-[13px] leading-5 text-ink">{error}</p>
            {draftId ? (
              <Link
                href={`/jobs/${draftId}`}
                className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.1em] text-accent hover:underline"
              >
                <FileVideo className="h-3 w-3" />
                Open the draft
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-tertiary">
          <span>No account</span>
          <span aria-hidden className="text-line-strong">·</span>
          <span>No watermark</span>
          <span aria-hidden className="text-line-strong">·</span>
          <span>Runs on your hardware</span>
          <span aria-hidden className="text-line-strong">·</span>
          <Link href="/studio" className="transition-colors hover:text-ink">
            Advanced options
          </Link>
        </div>
      </div>
    </div>
  );
}
