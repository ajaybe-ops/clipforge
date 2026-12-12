"use client";

/**
 * Tooltip — black card, mono type, 200ms delay.
 *
 * Intent: the tooltip is a label from a hardware panel, not a speech bubble.
 * It appears below the trigger with a 4px rise, no arrow, no shadow.
 */

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "bottom";
  delay?: number;
  className?: string;
}

export function Tooltip({
  content,
  children,
  side = "bottom",
  delay = 200,
  className,
}: TooltipProps) {
  const [open, setOpen] = React.useState(false);
  const timer = React.useRef<number | null>(null);
  const reduced = useReducedMotion();

  React.useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const show = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    if (timer.current) window.clearTimeout(timer.current);
    setOpen(false);
  };

  return (
    <span
      className={cn("relative inline-flex", className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={hide}
    >
      {children}
      <AnimatePresence>
        {open ? (
          <motion.span
            role="tooltip"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: side === "bottom" ? -4 : 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className={cn(
              "pointer-events-none absolute left-1/2 z-[80] w-max max-w-[240px] -translate-x-1/2 rounded-[6px] bg-black px-2.5 py-1.5 font-mono text-[12px] leading-4 text-ink",
              side === "bottom" ? "top-[calc(100%+8px)]" : "bottom-[calc(100%+8px)]",
            )}
          >
            {content}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}
