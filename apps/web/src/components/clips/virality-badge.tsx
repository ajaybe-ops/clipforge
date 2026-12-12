"use client";

/**
 * ViralityBadge — the score as an instrument reading.
 *
 * Intent: a black chip with a 1px semantic border, no gauge, no dial. The
 * number is set in Instrument Serif and springs from 0 to its value over
 * 800ms so it feels measured rather than counted. The chip is the only
 * place a score gets chrome.
 */

import * as React from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";
import { scoreColor } from "@/lib/design-tokens";

export interface ViralityBadgeProps {
  score: number;
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
}

const sizes = {
  sm: { box: "h-7 min-w-7 px-1.5", number: "text-[15px]", label: "text-[8px]" },
  md: { box: "h-9 min-w-9 px-2", number: "text-xl", label: "text-[8px]" },
  lg: { box: "h-12 min-w-12 px-2.5", number: "text-3xl", label: "text-[9px]" },
};

/**
 * The chip is deliberately theme-independent: a near-black plate that sits on
 * top of video in both light and dark. Colours are inlined from `scoreColor`
 * so the semantic score border survives the theme flip; Tailwind's
 * `border-score-*` utilities would resolve to the darker light-theme palette
 * and disappear against the black plate.
 */
const PLATE = "rgb(10 10 11 / 0.86)";

export function ViralityBadge({ score, size = "md", label = "Virality", className }: ViralityBadgeProps) {
  const reduced = useReducedMotion();
  const spring = useSpring(0, { stiffness: 120, damping: 26, mass: 0.8 });
  const rounded = useTransform(spring, (value) => Math.round(value));
  const color = scoreColor(score);
  const s = sizes[size];

  React.useEffect(() => {
    spring.set(Math.max(0, Math.min(100, score)));
  }, [score, spring]);

  return (
    <span
      aria-label={`${label} ${Math.round(score)} out of 100`}
      style={{ backgroundColor: PLATE, borderColor: color, color }}
      className={cn(
        "inline-flex flex-col items-center justify-center rounded-[4px] border",
        s.box,
        className,
      )}
    >
      <motion.span
        aria-hidden
        className={cn("font-serif leading-none tracking-[-0.02em]", s.number)}
        style={{ color }}
      >
        {reduced ? Math.round(score) : rounded}
      </motion.span>
      <span
        aria-hidden
        className={cn(
          "mt-0.5 font-mono uppercase tracking-[0.12em]",
          s.label,
        )}
        style={{ color, opacity: 0.8 }}
      >
        score
      </span>
    </span>
  );
}
