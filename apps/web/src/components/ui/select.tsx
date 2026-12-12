"use client";

/**
 * Select — native control, custom clothes.
 *
 * Intent: keeps native keyboard and mobile behavior, but the chevron and
 * 40px well match Input. No custom listbox reimplementation.
 */

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  options: SelectOption[];
  containerClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, hint, options, className, containerClassName, id, ...props }, ref) => {
    const generated = React.useId();
    const selectId = id ?? generated;
    return (
      <div className={cn("w-full", containerClassName)}>
        {label ? (
          <label
            htmlFor={selectId}
            className="mb-1.5 block text-[13px] font-medium text-ink-secondary"
          >
            {label}
          </label>
        ) : null}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            className={cn(
              "h-10 w-full appearance-none rounded-md border border-line bg-inset px-3 pr-9 text-sm text-ink transition-colors duration-micro hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:opacity-50",
              className,
            )}
            {...props}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
        </div>
        {hint ? <p className="mt-1.5 text-[11px] text-ink-tertiary">{hint}</p> : null}
      </div>
    );
  },
);
Select.displayName = "Select";
