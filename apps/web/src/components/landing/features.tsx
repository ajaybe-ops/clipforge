import {
  Captions,
  Crosshair,
  Flame,
  Image as ImageIcon,
  Layers,
  Plug,
  ScanFace,
  ThumbsUp,
} from "lucide-react";

const FEATURES = [
  {
    icon: Flame,
    title: "Virality engine, explained",
    body: "Every candidate is scored on hook strength, emotional arc, pay-off timing, quotability and comment-bait. You see all five bars — not a magic number you have to trust.",
    accent: "from-orange-400/20 to-red-500/5",
    iconColor: "text-orange-300",
  },
  {
    icon: ScanFace,
    title: "Smart reframe 2.0",
    body: "Face tracking keeps the active speaker centered while a smoothed crop path avoids jitter. Choose center, face-follow, or a static template.",
    accent: "from-fuchsia-400/20 to-violet-500/5",
    iconColor: "text-fuchsia-300",
  },
  {
    icon: ImageIcon,
    title: "Thumbnail studio",
    body: "Three 9:16 variants per clip: frame selection by face confidence and sharpness, Pillow composition by default, or FLUX.1-schnell through your local ComfyUI.",
    accent: "from-cyan-400/20 to-blue-500/5",
    iconColor: "text-cyan-300",
  },
  {
    icon: Captions,
    title: "Ten caption styles",
    body: "Hormozi, Karaoke, MrBeast, Minimal, Bold Box, Neon, Podcast, Pop, Impact, Clean. Word-level ASS timing with karaoke highlights and optional emoji injection.",
    accent: "from-yellow-400/20 to-amber-500/5",
    iconColor: "text-yellow-300",
  },
  {
    icon: Layers,
    title: "Batch overnight",
    body: "Drop ten long videos. Celery works through them while you sleep. Wake up to a grid of scored, captioned, thumbnailed clips ready for review.",
    accent: "from-violet-400/20 to-indigo-500/5",
    iconColor: "text-violet-300",
  },
  {
    icon: Plug,
    title: "API + webhooks",
    body: "REST endpoints and signed webhooks fire when a clip or project is ready. Wire it into Zapier, n8n, or your own publishing pipeline.",
    accent: "from-emerald-400/20 to-teal-500/5",
    iconColor: "text-emerald-300",
  },
];

const EXTRAS = [
  { icon: Crosshair, label: "Scene-cut aware" },
  { icon: ThumbsUp, label: "A/B thumbnail stats" },
  { icon: Captions, label: "100 ms caption sync" },
  { icon: Plug, label: "YouTube URL import" },
];

export function Features() {
  return (
    <section id="features" className="relative border-t border-white/[0.06] py-20 sm:py-28">
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="section-label">Why ClipForge</span>
          <h2 className="mt-5 text-3xl font-semibold tracking-tight sm:text-5xl">
            Not another <span className="line-through decoration-red-400/60">clip cutter</span>.
            <br />
            <span className="text-gradient-brand">A full post-production brain.</span>
          </h2>
          <p className="mt-4 text-sm leading-7 text-muted-foreground sm:text-base">
            The parts that usually cost $29/month are the parts we made open source.
            Every step runs locally and every score is inspectable.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <article
              key={feature.title}
              className={`group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br ${feature.accent} p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-white/15`}
            >
              <div className="mb-5 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/20">
                <feature.icon className={`h-5 w-5 ${feature.iconColor}`} />
              </div>
              <h3 className="text-base font-semibold tracking-tight">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.body}</p>
              <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/[0.03] blur-2xl transition-opacity group-hover:opacity-100" />
            </article>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {EXTRAS.map((extra) => (
            <span
              key={extra.label}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-muted-foreground"
            >
              <extra.icon className="h-3.5 w-3.5 text-fuchsia-300" />
              {extra.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
