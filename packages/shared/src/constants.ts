import type {
  CaptionStyleId,
  CaptionStylePreset,
  ExportPreset,
  PlatformId,
  ScoreBreakdown,
} from "./types";

export const GUEST_USER_ID = "00000000-0000-0000-0000-000000000001";
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_SOURCE_SECONDS = 2 * 60 * 60;

/** Weights sum to 1. Every score is 0-100. */
export const SCORE_WEIGHTS: Record<keyof ScoreBreakdown, number> = {
  hook: 0.28,
  emotion: 0.18,
  quotability: 0.18,
  retention: 0.2,
  shareability: 0.16,
};

export const SCORE_LABELS: Record<keyof ScoreBreakdown, { label: string; hint: string }> = {
  hook: { label: "Hook", hint: "Does the first 3 seconds stop the scroll?" },
  emotion: { label: "Emotion", hint: "Is there a real emotional arc or stakes?" },
  quotability: { label: "Quotable", hint: "Would someone repeat or screenshot this?" },
  retention: { label: "Retention", hint: "Does tension build until the pay-off?" },
  shareability: { label: "Shareable", hint: "Does it spark comments, tags or debate?" },
};

export const CAPTION_STYLES: CaptionStylePreset[] = [
  {
    id: "hormozi",
    name: "Hormozi",
    description: "ALL CAPS, fat white text, yellow active word, hard black stroke.",
    accent: "#FACC15",
    swatch: "from-yellow-400 to-amber-600",
  },
  {
    id: "karaoke",
    name: "Karaoke",
    description: "Clean white line; the spoken word lights up green in sync.",
    accent: "#22C55E",
    swatch: "from-emerald-400 to-green-600",
  },
  {
    id: "mrbeast",
    name: "MrBeast",
    description: "Huge yellow caps, blue drop shadow, maximum energy.",
    accent: "#FDE047",
    swatch: "from-yellow-300 to-orange-500",
  },
  {
    id: "minimal",
    name: "Minimal",
    description: "Small, centered, subtle shadow. Lets the footage breathe.",
    accent: "#E5E7EB",
    swatch: "from-zinc-300 to-zinc-500",
  },
  {
    id: "boldbox",
    name: "Bold Box",
    description: "White text inside an opaque black box. Unmissable on any frame.",
    accent: "#FFFFFF",
    swatch: "from-zinc-100 to-zinc-400",
  },
  {
    id: "neon",
    name: "Neon",
    description: "Cyan glow, magenta highlights, dark outline. Very 2026.",
    accent: "#22D3EE",
    swatch: "from-cyan-400 to-fuchsia-500",
  },
  {
    id: "podcast",
    name: "Podcast",
    description: "Editorial serif-ish caps in the lower third with a brand bar.",
    accent: "#A78BFA",
    swatch: "from-violet-400 to-indigo-600",
  },
  {
    id: "pop",
    name: "Pop",
    description: "Pink and purple gradient vibe with bouncy active words.",
    accent: "#F472B6",
    swatch: "from-pink-400 to-purple-600",
  },
  {
    id: "impact",
    name: "Impact",
    description: "Condensed headline type, red active word, documentary feel.",
    accent: "#F87171",
    swatch: "from-red-400 to-rose-600",
  },
  {
    id: "clean",
    name: "Clean",
    description: "Sentence case, medium weight, thumbnail-friendly and calm.",
    accent: "#60A5FA",
    swatch: "from-blue-400 to-sky-600",
  },
];

export const CAPTION_STYLE_IDS = CAPTION_STYLES.map((s) => s.id) as CaptionStyleId[];

export const EXPORT_PRESETS: ExportPreset[] = [
  {
    id: "tiktok",
    platform: "tiktok",
    label: "TikTok",
    width: 1080,
    height: 1920,
    maxSeconds: 600,
    safeZone: { top: 0.12, bottom: 0.18, left: 0.06, right: 0.12 },
  },
  {
    id: "reels",
    platform: "reels",
    label: "Instagram Reels",
    width: 1080,
    height: 1920,
    maxSeconds: 90,
    safeZone: { top: 0.14, bottom: 0.2, left: 0.05, right: 0.05 },
  },
  {
    id: "shorts",
    platform: "shorts",
    label: "YouTube Shorts",
    width: 1080,
    height: 1920,
    maxSeconds: 180,
    safeZone: { top: 0.08, bottom: 0.14, left: 0.05, right: 0.12 },
  },
  {
    id: "linkedin",
    platform: "linkedin",
    label: "LinkedIn",
    width: 1080,
    height: 1920,
    maxSeconds: 600,
    safeZone: { top: 0.1, bottom: 0.16, left: 0.07, right: 0.07 },
  },
  {
    id: "twitter",
    platform: "twitter",
    label: "X / Twitter",
    width: 1080,
    height: 1920,
    maxSeconds: 140,
    safeZone: { top: 0.1, bottom: 0.18, left: 0.06, right: 0.14 },
  },
];

export const PLATFORM_LABELS: Record<PlatformId, string> = {
  tiktok: "TikTok",
  reels: "Instagram Reels",
  shorts: "YouTube Shorts",
  linkedin: "LinkedIn",
  twitter: "X / Twitter",
};

/**
 * Publicly reported engagement peaks, aggregated across creator surveys.
 * Treat as a starting hypothesis, then let your own analytics win.
 */
export const BEST_POSTING_TIMES: Record<
  PlatformId,
  { days: string[]; times: string[]; note: string }
> = {
  tiktok: {
    days: ["Tue", "Thu", "Fri"],
    times: ["6:00–9:00 AM", "7:00–11:00 PM"],
    note: "Evening scroll is strongest; post 30–60 min before your audience's peak.",
  },
  reels: {
    days: ["Mon", "Wed", "Fri"],
    times: ["11:00 AM–1:00 PM", "7:00–9:00 PM"],
    note: "Lunch and post-dinner windows; Reels keep distributing for 48h.",
  },
  shorts: {
    days: ["Wed", "Thu", "Sat"],
    times: ["12:00–3:00 PM", "5:00–8:00 PM"],
    note: "Shorts surface around commute and early evening; consistency beats exact time.",
  },
  linkedin: {
    days: ["Tue", "Wed", "Thu"],
    times: ["7:30–9:00 AM", "12:00–1:00 PM"],
    note: "Weekday business hours; native video gets a longer testing window.",
  },
  twitter: {
    days: ["Mon", "Tue", "Wed"],
    times: ["8:00–10:00 AM", "6:00–9:00 PM"],
    note: "News cycles matter more than the clock; reply to your own post with the clip.",
  },
};

export function weightedOverall(scores: ScoreBreakdown): number {
  const value =
    scores.hook * SCORE_WEIGHTS.hook +
    scores.emotion * SCORE_WEIGHTS.emotion +
    scores.quotability * SCORE_WEIGHTS.quotability +
    scores.retention * SCORE_WEIGHTS.retention +
    scores.shareability * SCORE_WEIGHTS.shareability;
  return Math.round(clamp(value, 0, 100));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function scoreTone(score: number): "hot" | "warm" | "cool" {
  if (score >= 80) return "hot";
  if (score >= 60) return "warm";
  return "cool";
}

export function scoreToneClasses(score: number): string {
  const tone = scoreTone(score);
  if (tone === "hot") return "border-orange-400/40 bg-orange-500/15 text-orange-200";
  if (tone === "warm") return "border-amber-300/30 bg-amber-400/10 text-amber-200";
  return "border-sky-300/30 bg-sky-400/10 text-sky-200";
}

export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || Number.isNaN(totalSeconds)) return "—";
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

export function getCaptionStyle(id: string): CaptionStylePreset {
  return CAPTION_STYLES.find((style) => style.id === id) ?? CAPTION_STYLES[0];
}

export function getExportPreset(id: string): ExportPreset {
  return EXPORT_PRESETS.find((preset) => preset.id === id) ?? EXPORT_PRESETS[0];
}

export function suggestBestPostingTime(platform: PlatformId): {
  day: string;
  time: string;
  note: string;
} {
  const entry = BEST_POSTING_TIMES[platform] ?? BEST_POSTING_TIMES.tiktok;
  const dayIndex = new Date().getDay(); // 0 = Sunday
  const nextDay = entry.days.find((day) => {
    const target = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(day);
    return target >= dayIndex;
  });
  return {
    day: nextDay ?? entry.days[0],
    time: entry.times[0],
    note: entry.note,
  };
}

export function youtubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "youtu.be") return parsed.pathname.slice(1) || null;
    if (!/(^|\.)youtube\.com$/.test(parsed.hostname)) return null;
    if (parsed.pathname === "/watch") return parsed.searchParams.get("v");
    const shorts = parsed.pathname.match(/^\/shorts\/([\w-]{6,})/);
    if (shorts) return shorts[1];
    const embed = parsed.pathname.match(/^\/embed\/([\w-]{6,})/);
    if (embed) return embed[1];
    return null;
  } catch {
    return null;
  }
}

export function isSupportedVideoFile(filename: string): boolean {
  return /\.(mp4|mov|mkv|m4v|webm|avi)$/i.test(filename);
}
