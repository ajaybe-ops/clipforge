/**
 * DESIGN TOKENS — "The Editing Bay"
 *
 * Single source of truth for ClipForge's visual language. Import these from
 * Tailwind (tailwind.config.ts), React components, and Framer Motion. Never
 * hard-code a hex value in a component; if a value is missing here, add it
 * here first.
 *
 * Intent: an all-night edit suite. Near-black warmth, one sodium-orange
 * accent used sparingly, editorial serif for numbers, mono for instrument
 * readouts, and hairlines instead of shadows.
 */

export const colors = {
  /** True near-black with a trace of warmth — not #000. */
  void: "#0A0A0B",
  /** Primary surface. */
  panel: "#111113",
  /** Cards, modals. */
  elevated: "#18181B",
  /** Hover state for elevated cards. */
  elevatedHover: "#1C1C1F",
  /** Recessed wells, inputs. */
  inset: "#0E0E10",
  line: {
    /** Hairline borders. Never 2px. */
    DEFAULT: "#232326",
    strong: "#2E2E33",
  },
  ink: {
    DEFAULT: "#F4F4F5",
    secondary: "#A1A1AA",
    /** Bumped from #6B6B73 so 11px mono metadata still clears 4.5:1 on panel. */
    tertiary: "#7F7F89",
    inverse: "#0A0A0B",
  },
  /** The only chromatic accent. Use at most once per viewport. */
  accent: {
    DEFAULT: "#FF4D1A",
    hover: "#FF6534",
    glow: "rgba(255, 77, 26, 0.12)",
  },
  /** Semantic colour is reserved for virality scores + status. */
  score: {
    high: "#4ADE80",
    mid: "#FBBF24",
    /** Bumped from #71717A so the numeric readout clears 4.5:1 on panel. */
    low: "#85858E",
  },
  danger: "#EF4444",
  success: "#22C55E",
} as const;

export const space = {
  1: "4px",
  2: "8px",
  3: "12px",
  4: "16px",
  6: "24px",
  8: "32px",
  12: "48px",
  16: "64px",
  24: "96px",
  32: "128px",
} as const;

export const radius = {
  xs: "2px",
  /** Buttons and inputs — subtle, not bubbly. */
  control: "8px",
  /** Cards and panels. */
  card: "12px",
  /** Modals. */
  modal: "16px",
  /** Video frames and thumbnails. */
  frame: "6px",
  full: "9999px",
} as const;

export const type = {
  xs: { size: "11px", lineHeight: "1.4", tracking: "0.01em" },
  sm: { size: "13px", lineHeight: "1.5", tracking: "0em" },
  base: { size: "15px", lineHeight: "1.6", tracking: "-0.01em" },
  lg: { size: "18px", lineHeight: "1.5", tracking: "-0.01em" },
  xl: { size: "24px", lineHeight: "1.3", tracking: "-0.02em" },
  "2xl": { size: "32px", lineHeight: "1.2", tracking: "-0.02em" },
  "3xl": { size: "48px", lineHeight: "1.1", tracking: "-0.03em" },
  "4xl": { size: "72px", lineHeight: "1", tracking: "-0.03em" },
} as const;

export const fonts = {
  display:
    "var(--font-instrument-serif), 'Iowan Old Style', 'Times New Roman', serif",
  sans:
    "var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
  mono:
    "var(--font-geist-mono), ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, monospace",
} as const;

/** Cubic bezier tuples, consumable by CSS and Framer Motion. */
export const ease = {
  outExpo: [0.16, 1, 0.3, 1],
  inOutQuart: [0.76, 0, 0.24, 1],
} as const;

export const duration = {
  micro: 0.12,
  small: 0.18,
  standard: 0.3,
  large: 0.42,
  ambient: 6,
} as const;

export const motion = {
  spring: { type: "spring", stiffness: 400, damping: 30 },
  softSpring: { type: "spring", stiffness: 220, damping: 26 },
  reveal: { duration: duration.large, ease: ease.outExpo },
  micro: { duration: duration.micro, ease: ease.outExpo },
  press: { scale: 0.98 },
} as const;

export const breakpoints = {
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  "2xl": "1536px",
} as const;

export const layout = {
  /** Marketing content rail. */
  content: "1240px",
  /** Ingest dropzone. */
  dropzone: "720px",
  /** Modal width. */
  modal: "520px",
} as const;

/** Virality score → semantic colour. Keep thresholds in one place. */
export function scoreColor(score: number): string {
  if (score >= 80) return colors.score.high;
  if (score >= 60) return colors.score.mid;
  return colors.score.low;
}

export function scoreTone(score: number): "high" | "mid" | "low" {
  if (score >= 80) return "high";
  if (score >= 60) return "mid";
  return "low";
}

export const stageLabels = [
  "TRANSCRIBE",
  "DETECT",
  "REFRAME",
  "CAPTION",
  "EXPORT",
] as const;

export type StageLabel = (typeof stageLabels)[number];
