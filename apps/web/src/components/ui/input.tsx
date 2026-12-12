"use client";

/**
 * Input — a recessed well in the console.
 *
 * Intent: labels always sit above the field (no floating-label tricks),
 * the field is inset-colored with a hairline, and focus lights the border
 * in sodium orange plus a 12% glow. 40px tall, 8px radius.
 */

import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  mono?: boolean;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      hint,
      error,
      leading,
      trailing,
      mono,
      className,
      containerClassName,
      id,
      ...props
    },
    ref,
  ) => {
    const generated = React.useId();
    const inputId = id ?? generated;
    const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

    return (
      <div className={cn("w-full", containerClassName)}>
        {label ? (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-[13px] font-medium text-ink-secondary"
          >
            {label}
          </label>
        ) : null}
        <div className="relative">
          {leading ? (
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary">
              {leading}
            </span>
          ) : null}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              "h-10 w-full rounded-md border border-line bg-inset px-3 text-sm text-ink transition-colors duration-micro ease-expo placeholder:text-ink-tertiary hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50",
              leading ? "pl-9" : undefined,
              trailing ? "pr-9" : undefined,
              mono ? "font-mono text-[13px]" : undefined,
              error ? "border-danger/60" : undefined,
              className,
            )}
            {...props}
          />
          {trailing ? (
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-tertiary">
              {trailing}
            </span>
          ) : null}
        </div>
        {error ? (
          <p id={`${inputId}-error`} role="alert" className="mt-1.5 text-[11px] text-danger">
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="mt-1.5 text-[11px] text-ink-tertiary">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
Input.displayName = "Input";
