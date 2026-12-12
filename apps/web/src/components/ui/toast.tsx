"use client";

/**
 * Toast — a strip of teletype paper at the bottom right.
 *
 * Intent: 320px, elevated stock, 12px corners, a 2px semantic strip on the
 * left edge and a mono timestamp on the right. Clicking anywhere dismisses
 * it; there is no close X. Auto-dismiss after 4s. Stacked newest-last.
 */

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export type ToastTone = "default" | "success" | "danger";

export interface ToastItem {
  id: string;
  message: React.ReactNode;
  tone: ToastTone;
  createdAt: Date;
}

interface ToastContextValue {
  toast: (message: React.ReactNode, tone?: ToastTone) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const strip: Record<ToastTone, string> = {
  default: "bg-accent",
  success: "bg-success",
  danger: "bg-danger",
};

function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function Toast({
  item,
  onDismiss,
  duration = 4000,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
  duration?: number;
}) {
  const reduced = useReducedMotion();

  React.useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(item.id), duration);
    return () => window.clearTimeout(timer);
  }, [item.id, duration, onDismiss]);

  return (
    <motion.button
      layout
      type="button"
      onClick={() => onDismiss(item.id)}
      initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={reduced ? { duration: 0 } : { duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      role={item.tone === "danger" ? "alert" : "status"}
      className="relative flex w-full items-start gap-3 overflow-hidden rounded-xl border border-line bg-elevated px-3.5 py-3 text-left outline-none transition-colors hover:border-line-strong"
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-0.5", strip[item.tone])} />
      <span className="min-w-0 flex-1 pl-1 text-[13px] leading-5 text-ink">
        {item.message}
      </span>
      <span className="shrink-0 font-mono text-[10px] leading-5 text-ink-tertiary">
        {formatTime(item.createdAt)}
      </span>
    </motion.button>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);

  const dismiss = React.useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = React.useCallback((message: React.ReactNode, tone: ToastTone = "default") => {
    const item: ToastItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      message,
      tone,
      createdAt: new Date(),
    };
    setItems((current) => [...current.slice(-3), item]);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-[120] flex w-[320px] max-w-[calc(100vw-2rem)] flex-col gap-2"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <div key={item.id} className="pointer-events-auto">
              <Toast item={item} onDismiss={dismiss} />
            </div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used inside <ToastProvider>.");
  }
  return context.toast;
}
