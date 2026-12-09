import { ArrowDown, Cpu, Database, Film, Scissors, Type, Wand2 } from "lucide-react";

const STEPS = [
  {
    icon: Film,
    step: "01",
    title: "Ingest anything",
    body: "Drop an MP4/MOV/MKV up to 2 hours, or paste a YouTube link. yt-dlp downloads it; FFmpeg probes it; nothing is sent to a third party.",
    code: "POST /api/projects → presigned MinIO PUT",
  },
  {
    icon: Cpu,
    step: "02",
    title: "Transcribe locally",
    body: "faster-whisper large-v3 extracts word-level timestamps. CUDA is auto-detected, with int8 CPU fallback and a scripted mock mode for demos.",
    code: "faster-whisper large-v3 · word_timestamps=True",
  },
  {
    icon: Wand2,
    step: "03",
    title: "Score the moments",
    body: "Sliding 45 s windows go to Llama 3.1 8B on Ollama. It returns five scores plus the best 15–60 s subrange. If the model is down, a deterministic heuristic takes over.",
    code: "Ollama → strict JSON → merge overlapping candidates",
  },
  {
    icon: Scissors,
    step: "04",
    title: "Render the vertical",
    body: "FFmpeg crops to 1080×1920 with a center or face-following path, burns ASS karaoke captions, normalizes loudness, and encodes with NVENC when available.",
    code: "h264 · CRF 20 · AAC 192k · +faststart",
  },
  {
    icon: Type,
    step: "05",
    title: "Captions + thumbnails",
    body: "Ten caption presets with word-level highlighting. Three thumbnail variants from the most expressive frames, composed with Pillow or FLUX via ComfyUI.",
    code: "ASS word events · 10 ms precision",
  },
  {
    icon: Database,
    step: "06",
    title: "Deliver & integrate",
    body: "Postgres holds every score and artifact. The UI streams progress via SSE. Webhooks fire with HMAC signatures when a clip is ready.",
    code: "project.ready → your n8n workflow",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative border-t border-white/[0.06] py-20 sm:py-28">
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="section-label">Under the hood</span>
          <h2 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
            Six stages. Zero cloud lock-in.
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Read the code. Swap the models. Run it on a laptop or a homelab GPU.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step, index) => (
            <div key={step.step} className="relative rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                  <step.icon className="h-4 w-4 text-fuchsia-300" />
                </span>
                <span className="font-mono text-xs text-muted-foreground">{step.step}</span>
              </div>
              <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.body}</p>
              <code className="mt-4 block truncate rounded-lg border border-white/[0.06] bg-black/30 px-3 py-2 font-mono text-[10px] text-muted-foreground">
                {step.code}
              </code>
              {index === 2 ? (
                <div className="absolute -bottom-3 left-1/2 hidden -translate-x-1/2 rounded-full border border-white/10 bg-background p-1 lg:block">
                  <ArrowDown className="h-3 w-3 text-muted-foreground" />
                </div>
              ) : null}
            </div>
          ))}
        </div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-white/[0.08] bg-black/40">
          <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
            <span className="ml-2 font-mono text-[10px] text-muted-foreground">terminal</span>
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-[11px] leading-6 text-muted-foreground sm:text-xs">
            <code>{`$ git clone https://github.com/ajaybe-ops/clipforge && cd clipforge
$ cp .env.example .env
$ docker compose --env-file .env -f infra/docker-compose.yml up -d
  ✓ postgres  ✓ redis  ✓ minio  ✓ ollama (llama3.1:8b)  ✓ worker  ✓ web

$ clipforge process podcast.mp4 --out ./clips
  ingest      [████████████████████████] 100.0%  Probing media
  transcribe  [████████████████████████] 100.0%  Transcript ready · 12,904 words
  detect      [████████████████████████] 100.0%  Selected 8 postable moments
  render      [████████████████████████] 100.0%  Clip rendered in 9.4s
  ✓ 8 clips in 3m 12s → ./clips`}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
