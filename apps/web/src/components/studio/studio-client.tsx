"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Captions,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Cpu,
  Film,
  Flame,
  Gauge,
  Image as ImageIcon,
  Link2,
  Loader2,
  Scissors,
  Sparkles,
  TriangleAlert,
  UploadCloud,
  Wand2,
  XCircle,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import {
  type CreateProjectResponse,
  type ProjectDTO,
  MAX_UPLOAD_BYTES,
  formatBytes,
  formatDuration,
  youtubeVideoId,
} from "@clipforge/shared";
import { Badge, Button, Card, CardContent, Input, Progress } from "@clipforge/ui";
import { UploadZone } from "@/components/studio/upload-zone";
import { cn, timeAgo } from "@/lib/utils";
import {
  clipCountCopy,
  displayedProgress,
  projectStatusLabel,
  projectStatusVariant,
} from "@/lib/clip-view";

interface StudioClientProps {
  recent: ProjectDTO[];
  dbError: string | null;
}

interface Capabilities {
  mode?: string;
  ffmpeg?: boolean;
  cuda?: boolean;
  transcription?: {
    backend?: string;
    requested?: string;
    model?: string;
    whisper_installed?: boolean;
    vosk_installed?: boolean;
    vosk_model?: string | null;
  };
  whisper?: { installed?: boolean; model?: string };
  llm?: {
    backend?: string;
    model?: string;
    ollama_reachable?: boolean;
  };
  thumbnails?: { provider?: string; comfyui_reachable?: boolean };
  storage?: { backend?: string };
  reframe?: string;
  encoder?: string;
}

type Phase = "idle" | "creating" | "uploading" | "starting";

const NEXT_STEPS = [
  {
    icon: Captions,
    title: "Word-level transcript",
    body: "faster-whisper in Docker or Vosk offline in local mode. Either way you get word timestamps.",
  },
  {
    icon: Flame,
    title: "Five-axis scoring",
    body: "Llama 3.1 on Ollama when it is running, or ClipForge's deterministic heuristic scorer.",
  },
  {
    icon: Scissors,
    title: "9:16 render",
    body: "Reframe, burn karaoke captions, normalize audio and encode with x264 or NVENC.",
  },
  {
    icon: ImageIcon,
    title: "Three thumbnails",
    body: "Pillow composer by default, or FLUX through your own ComfyUI if it is running.",
  },
];

function uploadWithProgress(
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    Object.entries(headers).forEach(([key, value]) => xhr.setRequestHeader(key, value));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Storage rejected the upload (HTTP ${xhr.status}).`));
    };
    xhr.onerror = () =>
      reject(new Error("Upload failed — check that the web app and storage are reachable."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(file);
  });
}

function CapabilityChip({
  ok,
  label,
  detail,
  icon: Icon,
}: {
  ok: boolean | undefined;
  label: string;
  detail?: string;
  icon: LucideIcon;
}) {
  const unknown = ok === undefined;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]",
        unknown
          ? "border-white/10 bg-white/[0.03] text-muted-foreground"
          : ok
            ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200"
            : "border-white/10 bg-white/[0.03] text-muted-foreground",
      )}
      title={detail}
    >
      <Icon className="h-3 w-3" />
      {label}
      {ok ? (
        <CheckCircle2 className="h-2.5 w-2.5" />
      ) : unknown ? (
        <CircleDashed className="h-2.5 w-2.5" />
      ) : (
        <XCircle className="h-2.5 w-2.5 opacity-60" />
      )}
    </span>
  );
}

export function StudioClient({ recent, dbError }: StudioClientProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"upload" | "youtube">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [uploadPercent, setUploadPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [capabilitiesLoaded, setCapabilitiesLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/capabilities")
      .then((response) => response.json())
      .then((payload: { available?: boolean; capabilities?: Capabilities }) => {
        if (cancelled) return;
        setCapabilities(payload.available ? (payload.capabilities ?? null) : null);
        setCapabilitiesLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setCapabilitiesLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const youtubeId = useMemo(() => youtubeVideoId(youtubeUrl), [youtubeUrl]);

  const canSubmit = useMemo(() => {
    if (busy) return false;
    if (mode === "upload") return Boolean(file);
    return Boolean(youtubeId);
  }, [busy, file, mode, youtubeId]);

  async function handleSubmit() {
    setError(null);
    if (mode === "upload" && !file) {
      setError("Choose a video file first.");
      return;
    }
    if (mode === "youtube" && !youtubeId) {
      setError("Paste a valid YouTube, Shorts or youtu.be URL.");
      return;
    }

    setBusy(true);
    setUploadPercent(0);
    let createdId: string | null = null;
    try {
      setPhase("creating");
      // Postgres can be down while the worker is still online, which used to
      // surface as a vague "could not create" error. Fail with the real cause.
      const health = (await fetch("/api/health", { cache: "no-store" })
        .then((response) => response.json())
        .catch(() => null)) as { components?: { database?: string } } | null;
      if (health?.components?.database && health.components.database !== "ok") {
        throw new Error(
          "The database is offline. Run `pnpm dev:local` (or start the Compose Postgres) and try again.",
        );
      }

      const body =
        mode === "upload" && file
          ? {
              sourceType: "upload",
              filename: file.name,
              contentType: file.type || "video/mp4",
              size: file.size,
              title: title.trim(),
            }
          : {
              sourceType: "youtube",
              sourceUrl: youtubeUrl.trim(),
              title: title.trim(),
            };

      const createResponse = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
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

      if (mode === "upload" && file && created.upload) {
        setPhase("uploading");
        await uploadWithProgress(
          created.upload.url,
          file,
          created.upload.headers ?? { "Content-Type": file.type || "video/mp4" },
          setUploadPercent,
        );
        setUploadPercent(100);
      }

      setPhase("starting");
      const startResponse = await fetch(`/api/projects/${created.project.id}/start`, {
        method: "POST",
      });
      const started = (await startResponse.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
      };
      if (!startResponse.ok) {
        const detail = started.detail ? ` (${started.detail})` : "";
        throw new Error(
          `${started.error ?? "The upload finished, but the worker did not accept the job. Check that the worker is running."}${detail}`,
        );
      }

      router.push(`/projects/${created.project.id}`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Something went wrong.";
      if (createdId) {
        // The project row already exists, so never pretend the upload failed:
        // surface it in the list and let the user retry from the project page.
        router.refresh();
        setError(`${message} The project was saved as a draft — open it from Recent runs to retry.`);
      } else {
        setError(message);
      }
      setPhase("idle");
    } finally {
      setBusy(false);
    }
  }

  const phaseCopy: Record<Phase, string> = {
    idle: "",
    creating: "Creating the project…",
    uploading: `Uploading your video — ${uploadPercent}%`,
    starting: "Handing it to the worker…",
  };

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] grid-bg opacity-70" />
      <div className="pointer-events-none absolute -top-24 left-1/2 h-[360px] w-[760px] -translate-x-1/2 glow-violet opacity-40" />

      <div className="relative mx-auto w-full max-w-7xl px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="section-label">
              <Wand2 className="h-3 w-3 text-fuchsia-300" />
              The studio
            </span>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
              Feed the <span className="text-gradient">forge</span>.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground">
              Drop a long video or paste a YouTube link. ClipForge does the transcription,
              the scoring, the vertical render and the thumbnails — locally.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              guest mode · no signup
            </Badge>
            <Badge variant="outline">2 GB / 2 h limit</Badge>
          </div>
        </div>

        {dbError ? (
          <div className="mt-8 flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-4 text-sm">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <p className="font-medium text-amber-100">Postgres is not reachable yet.</p>
              <p className="mt-1 text-xs leading-5 text-amber-100/70">
                Run{" "}
                <code className="rounded bg-black/30 px-1 py-0.5 font-mono">pnpm dev:local</code>{" "}
                to start a project-local database, apply the migrations and seed demo data — no
                Docker required. Already running Compose? Use{" "}
                <code className="rounded bg-black/30 px-1 py-0.5 font-mono">
                  docker compose --env-file .env -f infra/docker-compose.yml up -d postgres
                </code>
                . You can still explore this page.
              </p>
              <p className="mt-1 font-mono text-[10px] text-amber-100/40">{dbError}</p>
            </div>
          </div>
        ) : null}

        <div className="mt-8 grid gap-5 lg:grid-cols-[1.35fr_0.65fr] lg:items-start">
          <Card className="overflow-hidden bg-card/60">
            <div className="flex border-b border-white/[0.07]">
              {[
                { id: "upload" as const, label: "Upload a file", icon: UploadCloud },
                { id: "youtube" as const, label: "YouTube link", icon: Youtube },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setError(null);
                  }}
                  disabled={busy}
                  className={cn(
                    "relative flex flex-1 items-center justify-center gap-2 px-4 py-3.5 text-sm transition-colors",
                    mode === tab.id
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                  {mode === tab.id ? (
                    <span className="absolute inset-x-6 bottom-0 h-px bg-gradient-to-r from-transparent via-fuchsia-400 to-transparent" />
                  ) : null}
                </button>
              ))}
            </div>

            <CardContent className="space-y-5 p-5 sm:p-6" id="upload">
              {mode === "upload" ? (
                <UploadZone
                  file={file}
                  onFile={setFile}
                  onError={setError}
                  disabled={busy}
                />
              ) : (
                <div className="space-y-3">
                  <label htmlFor="youtube-url" className="text-xs font-medium text-muted-foreground">
                    YouTube, Shorts or youtu.be URL
                  </label>
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="youtube-url"
                      value={youtubeUrl}
                      onChange={(event) => {
                        setYoutubeUrl(event.target.value);
                        setError(null);
                      }}
                      placeholder="https://www.youtube.com/watch?v=…"
                      disabled={busy}
                      className="h-12 pl-9"
                      spellCheck={false}
                    />
                  </div>
                  <div
                    className={cn(
                      "rounded-xl border p-3 text-xs leading-5",
                      youtubeId
                        ? "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-100"
                        : "border-white/[0.08] bg-white/[0.02] text-muted-foreground",
                    )}
                  >
                    {youtubeId ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Video id <code className="font-mono">{youtubeId}</code> detected. yt-dlp
                        downloads up to 1080p on the worker.
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        <Youtube className="h-3.5 w-3.5" />
                        Only process content you have the rights to use.
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <div className="space-y-2">
                  <label htmlFor="project-title" className="text-xs font-medium text-muted-foreground">
                    Project title <span className="text-muted-foreground/60">(optional)</span>
                  </label>
                  <Input
                    id="project-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={
                      mode === "upload"
                        ? file?.name.replace(/\.[^.]+$/, "") ?? "Podcast episode 42"
                        : "YouTube import"
                    }
                    maxLength={180}
                    disabled={busy}
                  />
                </div>
                <Button
                  variant="brand"
                  size="lg"
                  onClick={handleSubmit}
                  disabled={!canSubmit}
                  className="h-10 sm:min-w-[150px]"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Working…
                    </>
                  ) : (
                    <>
                      <Scissors className="h-4 w-4" />
                      Forge clips
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>

              {busy ? (
                <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{phaseCopy[phase]}</span>
                    {phase === "uploading" ? (
                      <span className="font-mono text-[11px]">{uploadPercent}%</span>
                    ) : null}
                  </div>
                  <Progress
                    value={phase === "uploading" ? uploadPercent : phase === "starting" ? 96 : 12}
                    className="h-1.5"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Keep this tab open. Processing continues on the worker if you leave.
                  </p>
                </div>
              ) : null}

              {error ? (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="flex items-start gap-2.5 rounded-xl border border-red-400/25 bg-red-500/[0.07] p-3 text-xs leading-5 text-red-100"
                >
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" />
                  <span>{error}</span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="space-y-5">
            <Card className="bg-card/60">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    Local capabilities
                  </p>
                  <Gauge className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <CapabilityChip
                    ok={capabilitiesLoaded ? Boolean(capabilities) : undefined}
                    label={
                      capabilities
                        ? capabilities.mode === "local"
                          ? "local worker online"
                          : "worker online"
                        : "worker offline"
                    }
                    detail={capabilities ? undefined : "Rendering needs the FastAPI worker: pnpm dev:local or docker compose up -d worker"}
                    icon={Cpu}
                  />
                  <CapabilityChip
                    ok={capabilities?.cuda}
                    label={capabilities?.cuda ? "CUDA" : "CPU"}
                    detail="Speech-to-text device is auto-detected."
                    icon={Gauge}
                  />
                  <CapabilityChip
                    ok={
                      capabilities?.llm?.backend === "heuristic"
                        ? true
                        : capabilities?.llm?.ollama_reachable
                    }
                    label={
                      capabilities?.llm?.backend === "heuristic"
                        ? "heuristic scorer"
                        : capabilities?.llm?.model ?? "Ollama"
                    }
                    detail="Used for five-axis scoring. Ollama is optional."
                    icon={Flame}
                  />
                  <CapabilityChip
                    ok={
                      capabilities?.transcription
                        ? capabilities.transcription.backend !== "unavailable"
                        : capabilities?.whisper?.installed
                    }
                    label={
                      capabilities?.transcription?.model ||
                      capabilities?.whisper?.model ||
                      "speech-to-text"
                    }
                    detail="faster-whisper or Vosk, both local."
                    icon={Captions}
                  />
                  <CapabilityChip
                    ok={capabilities?.ffmpeg}
                    label="FFmpeg"
                    icon={Film}
                  />
                  <CapabilityChip
                    ok={capabilities?.thumbnails?.provider === "comfyui"
                      ? capabilities?.thumbnails?.comfyui_reachable
                      : true}
                    label={capabilities?.thumbnails?.provider ?? "thumbnails"}
                    icon={Sparkles}
                  />
                </div>
                <p className="mt-3 border-t border-white/[0.06] pt-3 text-[11px] leading-5 text-muted-foreground">
                  {capabilities
                    ? `${capabilities.mode === "local" ? "Local mode" : "Docker mode"} · storage: ${capabilities.storage?.backend ?? "s3"} · encoder: ${capabilities.encoder ?? "auto"} · reframe: ${capabilities.reframe ?? "center"}. Missing optional services degrade gracefully.`
                    : "Rendering is paused until the worker is online. Imports, projects and history keep working."}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/60">
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  What happens next
                </p>
                <ol className="mt-4 space-y-4">
                  {NEXT_STEPS.map((step, index) => (
                    <li key={step.title} className="flex gap-3">
                      <span className="relative mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                        <step.icon className="h-3.5 w-3.5 text-fuchsia-200" />
                        {index < NEXT_STEPS.length - 1 ? (
                          <span className="absolute left-1/2 top-full h-4 w-px -translate-x-1/2 bg-white/10" />
                        ) : null}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium">{step.title}</p>
                        <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">
                          {step.body}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          </div>
        </div>

        <section className="mt-14">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Recent runs</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Everything is stored in your Postgres. Deleting a project removes its rows
                immediately; add a bucket lifecycle rule to expire old media.
              </p>
            </div>
            <Link
              href="/#how"
              className="hidden items-center gap-1 text-xs text-muted-foreground hover:text-foreground sm:inline-flex"
            >
              How it works <ChevronRight className="h-3 w-3" />
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-white/[0.1] bg-white/[0.015] px-6 py-12 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
                <Film className="h-5 w-5 text-muted-foreground" />
              </span>
              <p className="mt-3 text-sm font-medium">No runs yet</p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                Your first upload will appear here with live pipeline status, clips, scores and
                downloads.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recent.map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 transition-all hover:-translate-y-0.5 hover:border-white/15 hover:bg-white/[0.035]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-gradient-to-br from-violet-500/20 to-fuchsia-500/10">
                        {project.sourceType === "youtube" ? (
                          <Youtube className="h-4 w-4 text-red-300" />
                        ) : (
                          <Film className="h-4 w-4 text-fuchsia-200" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{project.title}</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {project.durationSeconds
                            ? formatDuration(project.durationSeconds)
                            : project.sourceType === "youtube"
                              ? "YouTube"
                              : formatBytes(project.sizeBytes)}{" "}
                          · {timeAgo(project.createdAt)}
                        </p>
                      </div>
                    </div>
                    <Badge variant={projectStatusVariant(project.status)}>
                      {projectStatusLabel(project.status)}
                    </Badge>
                  </div>
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>{clipCountCopy(project)}</span>
                      <span>{displayedProgress(project)}%</span>
                    </div>
                    <Progress value={displayedProgress(project)} className="mt-1.5 h-1" />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                      {project.topScore ? `Top score ${Math.round(project.topScore)}` : "No score yet"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-fuchsia-200 opacity-0 transition-opacity group-hover:opacity-100">
                      Open <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <p className="mt-10 text-center text-[11px] text-muted-foreground">
          Files up to {formatBytes(MAX_UPLOAD_BYTES)} · 2 hours · local-first · AGPL-3.0
        </p>
      </div>
    </div>
  );
}
