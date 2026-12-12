import type { Config } from "tailwindcss";
import { fonts, radius, type } from "./src/lib/design-tokens";

/**
 * Tailwind mapping for "The Editing Bay" tokens. Legacy `hsl(var(--*))`
 * aliases stay so older surfaces keep working while they migrate to the
 * `void / panel / elevated / ink / line / accent` vocabulary.
 *
 * Every new token is a channel triplet (`--bg-void: 10 10 11`) referenced as
 * `rgb(var(--token) / <alpha-value>)`. That keeps opacity modifiers like
 * `border-line/60` working and lets `[data-theme="light"]` swap the entire
 * palette without a single component change.
 */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx,mdx}", "../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: { "2xl": "1240px" },
    },
    extend: {
      colors: {
        // Legacy aliases (kept for @clipforge/ui and older screens).
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },

        // Editing Bay tokens — all resolve through CSS channels so the light
        // theme flips them. See globals.css for the two palettes.
        void: token("bg-void"),
        panel: token("bg-panel"),
        elevated: {
          DEFAULT: token("bg-elevated"),
          hover: token("bg-elevated-hover"),
        },
        inset: token("bg-inset"),
        line: {
          DEFAULT: token("border-subtle"),
          strong: token("border-strong"),
        },
        ink: {
          DEFAULT: token("text-primary"),
          secondary: token("text-secondary"),
          tertiary: token("text-tertiary"),
          inverse: token("text-inverse"),
        },
        accent: {
          DEFAULT: token("accent"),
          hover: token("accent-hover"),
          foreground: token("text-inverse"),
        },
        score: {
          high: token("score-high"),
          mid: token("score-mid"),
          low: token("score-low"),
        },
        danger: token("danger"),
        success: token("success"),
      },
      borderRadius: {
        DEFAULT: radius.control,
        sm: radius.xs,
        md: radius.control,
        lg: radius.card,
        xl: radius.card,
        "2xl": radius.modal,
        "3xl": radius.modal,
        frame: radius.frame,
        full: radius.full,
      },
      fontFamily: {
        sans: [fonts.sans],
        mono: [fonts.mono],
        serif: [fonts.display],
        display: [fonts.display],
      },
      fontSize: {
        xs: [type.xs.size, { lineHeight: type.xs.lineHeight, letterSpacing: type.xs.tracking }],
        sm: [type.sm.size, { lineHeight: type.sm.lineHeight }],
        base: [type.base.size, { lineHeight: type.base.lineHeight, letterSpacing: type.base.tracking }],
        lg: [type.lg.size, { lineHeight: type.lg.lineHeight, letterSpacing: type.lg.tracking }],
        xl: [type.xl.size, { lineHeight: type.xl.lineHeight, letterSpacing: type.xl.tracking }],
        "2xl": [type["2xl"].size, { lineHeight: type["2xl"].lineHeight, letterSpacing: type["2xl"].tracking }],
        "3xl": [type["3xl"].size, { lineHeight: type["3xl"].lineHeight, letterSpacing: type["3xl"].tracking }],
        "4xl": [type["4xl"].size, { lineHeight: type["4xl"].lineHeight, letterSpacing: type["4xl"].tracking }],
      },
      transitionTimingFunction: {
        expo: "cubic-bezier(0.16, 1, 0.3, 1)",
        quart: "cubic-bezier(0.76, 0, 0.24, 1)",
      },
      transitionDuration: {
        micro: "120ms",
        small: "180ms",
        standard: "300ms",
        large: "420ms",
      },
      keyframes: {
        "reel-spin": {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        scan: {
          "0%": { transform: "translateX(-110%)" },
          "100%": { transform: "translateX(110%)" },
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "0.45" },
          "50%": { opacity: "1" },
        },
        "draw-line": {
          from: { transform: "scaleX(0)" },
          to: { transform: "scaleX(1)" },
        },
      },
      animation: {
        "reel-spin": "reel-spin 6s linear infinite",
        scan: "scan 2.6s cubic-bezier(0.16,1,0.3,1) infinite",
        "fade-up": "fade-up 420ms cubic-bezier(0.16,1,0.3,1) both",
        "pulse-soft": "pulse-soft 2.4s ease-in-out infinite",
        "draw-line": "draw-line 700ms cubic-bezier(0.16,1,0.3,1) both",
      },
      backgroundImage: {
        "grid-faint":
          "linear-gradient(to right, rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.02) 1px, transparent 1px)",
        "sodium-scan":
          "linear-gradient(90deg, transparent, rgba(255,77,26,0.55), transparent)",
      },
      backgroundSize: {
        grid: "48px 48px",
      },
      spacing: {
        content: "1240px",
      },
      maxWidth: {
        content: "1240px",
        dropzone: "720px",
        modal: "520px",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
