"use client";

/**
 * IconButton — a 32/40px square instrument key.
 *
 * Intent: icon actions live at the edge of content, never in a pill. They
 * are square, hairline-bordered, and reveal their name in a mono tooltip.
 * aria-label is required, so the visual language never costs accessibility.
 */

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "./tooltip";

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: LucideIcon;
  label: string;
  size?: 32 | 40;
  variant?: "secondary" | "ghost" | "danger";
  shortcut?: string;
}

const variants = {
  secondary:
    "border-line-strong bg-transparent text-ink-secondary hover:border-ink-tertiary hover:text-ink",
  ghost:
    "border-transparent bg-transparent text-ink-secondary hover:border-line hover:bg-panel hover:text-ink",
  danger:
    "border-line bg-transparent text-ink-secondary hover:border-danger/50 hover:text-danger",
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ icon: Icon, label, size = 32, variant = "secondary", shortcut, className, ...props }, ref) => {
    const reduced = useReducedMotion();
    return (
      <Tooltip content={shortcut ? `${label} · ${shortcut}` : label}>
        <motion.button
          ref={ref}
          type="button"
          aria-label={label}
          whileTap={reduced ? undefined : { scale: 0.94 }}
          transition={{ type: "spring", stiffness: 500, damping: 32 }}
          className={cn(
            "inline-grid place-items-center rounded-md border outline-none transition-colors duration-micro ease-expo disabled:pointer-events-none disabled:opacity-40",
            size === 32 ? "h-8 w-8" : "h-10 w-10",
            variants[variant],
            className,
          )}
          {...(props as React.ComponentProps<typeof motion.button>)}
        >
          <Icon className={size === 32 ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </motion.button>
      </Tooltip>
    );
  },
);
IconButton.displayName = "IconButton";
