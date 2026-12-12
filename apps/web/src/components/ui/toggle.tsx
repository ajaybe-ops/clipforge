"use client";

/**
 * Toggle — a Teenage Engineering hardware switch.
 *
 * Intent: deliberately not an iOS pill. A 32×18 rectangle with a 3px radius
 * and a square fill that slides 14px. On = sodium orange. The label sits to
 * the right and is always visible.
 */

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface ToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Toggle({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  id,
  className,
}: ToggleProps) {
  const generated = React.useId();
  const toggleId = id ?? generated;
  const reduced = useReducedMotion();

  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      {label || description ? (
        <label htmlFor={toggleId} className="min-w-0 cursor-pointer select-none">
          {label ? <span className="block text-[13px] font-medium text-ink">{label}</span> : null}
          {description ? (
            <span className="mt-0.5 block text-[11px] leading-4 text-ink-tertiary">
              {description}
            </span>
          ) : null}
        </label>
      ) : null}
      <button
        id={toggleId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={!label ? "Toggle" : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-[18px] w-8 shrink-0 items-center rounded-[3px] border p-[2px] transition-colors duration-micro disabled:opacity-40",
          checked
            ? "border-accent/60 bg-accent/15"
            : "border-line-strong bg-inset hover:border-ink-tertiary",
        )}
      >
        <motion.span
          aria-hidden
          animate={{ x: checked ? 14 : 0 }}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 34 }}
          className={cn(
            "block h-[12px] w-[12px] rounded-[2px]",
            checked ? "bg-accent" : "bg-ink-tertiary",
          )}
        />
      </button>
    </div>
  );
}
