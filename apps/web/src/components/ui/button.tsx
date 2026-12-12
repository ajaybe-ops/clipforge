"use client";

/**
 * Button — a physical console key.
 *
 * Intent: primary actions read like the one lit switch in a dark room. The
 * accent is the only colour; everything else is a hairline on panel stock.
 * Pressing scales to 0.98 so the control has mechanical weight, and power
 * users can reveal a mono shortcut badge by hovering.
 */

import * as React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";
import { motion as motionTokens } from "@/lib/design-tokens";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Optional keyboard hint shown on hover, e.g. "⏎" or "⌘K". */
  shortcut?: string;
  children?: React.ReactNode;
}

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-foreground hover:bg-accent-hover shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]",
  secondary:
    "border border-line-strong bg-transparent text-ink hover:border-ink-tertiary hover:bg-panel",
  ghost:
    "border border-transparent text-ink-secondary hover:border-line hover:bg-panel hover:text-ink",
  danger:
    "border border-danger/40 bg-danger/10 text-danger hover:border-danger/60 hover:bg-danger/15",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-xs",
  md: "h-10 gap-2 px-4 text-sm",
  lg: "h-11 gap-2 px-[16px] text-sm",
  icon: "h-8 w-8 p-0",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      shortcut,
      className,
      children,
      disabled,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const reduced = useReducedMotion();
    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        whileTap={reduced ? undefined : { scale: motionTokens.press.scale }}
        transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 32 }}
        aria-busy={loading || undefined}
        className={cn(
          "group relative inline-flex select-none items-center justify-center whitespace-nowrap rounded-md font-medium outline-none transition-colors duration-micro ease-expo disabled:pointer-events-none disabled:opacity-45",
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {loading ? (
          <span
            aria-hidden
            className="h-3 w-3 animate-pulse-soft rounded-[2px] bg-current"
          />
        ) : null}
        {children}
        {shortcut && size !== "icon" ? (
          <kbd className="pointer-events-none ml-1 hidden rounded-[3px] border border-current/20 px-1 py-px font-mono text-[10px] leading-4 opacity-0 transition-opacity duration-micro group-hover:opacity-55 sm:inline-block">
            {shortcut}
          </kbd>
        ) : null}
      </motion.button>
    );
  },
);
Button.displayName = "Button";
