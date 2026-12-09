import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "Is ClipForge really free?",
    a: "Yes. The code is AGPL-3.0. There is no hosted pricing page, no credit meter, no watermark upsell, and no telemetry. You pay only for your own hardware and electricity. Optional cloud storage (R2) or a hosted Postgres are supported but never required.",
  },
  {
    q: "Do I need a GPU?",
    a: "No. It runs on CPU with faster-whisper int8 and libx264. A GPU makes it far faster: large-v3 on CUDA and NVENC rendering can exceed 3× realtime. The worker auto-detects CUDA and falls back to CPU with a clear warning.",
  },
  {
    q: "How is this different from Opus Clip?",
    a: "Both turn long video into short clips. ClipForge is self-hosted, open source, and inspectable: you see the five-axis score breakdown, own the database and media, can swap the LLM or thumbnail model, and can call the API directly. You trade a polished SaaS for ownership and zero marginal cost.",
  },
  {
    q: "Does my footage leave my machine?",
    a: "In the default self-hosted setup, no. Uploads go to your MinIO, transcription runs locally, scoring goes to your Ollama instance, and FFmpeg renders locally. The only external network calls are optional ones you configure: YouTube downloads, hosted storage, or a remote OpenAI-compatible LLM endpoint.",
  },
  {
    q: "Can I import from YouTube?",
    a: "Yes. Paste a YouTube, Shorts, or youtu.be URL. yt-dlp downloads the best MP4 up to 1080p, then the normal pipeline runs. Respect copyright and platform terms — only process content you have the rights to use.",
  },
  {
    q: "What quality should I expect?",
    a: "Whisper large-v3 is typically under 4% WER on clean English audio. The virality engine is deliberately explainable, not oracular: expect roughly 6 of 10 clips to feel postable, then edit the winners. Rendering targets 1080×1920, CRF 20, AAC 192k, with captions synced to 10 ms.",
  },
  {
    q: "Can I use clips commercially?",
    a: "The software is AGPL-3.0. The footage and the model outputs are your responsibility. Whisper is MIT, FFmpeg is LGPL/GPL depending on build flags, Llama 3.1 has its own community license, and SDXL/FLUX variants have separate licenses. Review them for your use case.",
  },
  {
    q: "Does it work fully offline?",
    a: "Yes, after the one-time model downloads. Run `docker compose up`, pull llama3.1:8b, and let Whisper cache large-v3. From then on the entire pipeline — including the UI — works without internet access.",
  },
  {
    q: "How do I add real authentication?",
    a: "The MVP ships with guest mode: one default user, zero signup friction. The schema already has users, API keys and webhooks. Drop in Auth.js, Clerk, or Supabase Auth and scope queries by user_id. The UI is deliberately decoupled from auth so this is a contained change.",
  },
];

export function FAQ() {
  return (
    <section id="faq" className="relative border-t border-white/[0.06] py-20 sm:py-28">
      <div className="mx-auto w-full max-w-3xl px-5 sm:px-8">
        <div className="text-center">
          <span className="section-label">Questions</span>
          <h2 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
            The honest answers.
          </h2>
        </div>
        <div className="mt-10 divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
          {FAQS.map((item) => (
            <details key={item.q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-medium transition-colors hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
                {item.q}
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-5 pb-5 text-sm leading-7 text-muted-foreground">{item.a}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
