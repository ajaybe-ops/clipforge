"use client";

/**
 * Textarea — same recessed well as Input, taller.
 * Used for prompt notes and transcript edits. Resizes vertically only.
 */

import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, hint, error, className, containerClassName, id, ...props }, ref) => {
    const generated = React.useId();
    const textareaId = id ?? generated;
    return (
      <div className={cn("w-full", containerClassName)}>
        {label ? (
          <label
            htmlFor={textareaId}
            className="mb-1.5 block text-[13px] font-medium text-ink-secondary"
          >
            {label}
          </label>
        ) : null}
        <textarea
          ref={ref}
          id={textareaId}
          aria-invalid={error ? true : undefined}
          className={cn(
            "min-h-[120px] w-full resize-y rounded-md border border-line bg-inset px-3 py-2.5 text-sm leading-6 text-ink transition-colors duration-micro ease-expo placeholder:text-ink-tertiary hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:opacity-50",
            error ? "border-danger/60" : undefined,
            className,
          )}
          {...props}
        />
        {error ? (
          <p role="alert" className="mt-1.5 text-[11px] text-danger">
            {error}
          </p>
        ) : hint ? (
          <p className="mt-1.5 text-[11px] text-ink-tertiary">{hint}</p>
        ) : null}
      </div>
    );
  },
);
Textarea.displayName = "Textarea";
