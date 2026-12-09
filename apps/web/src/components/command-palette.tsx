"use client";

import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Command,
  FileVideo,
  Home,
  LayoutGrid,
  Search,
  Sparkles,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ACTIONS = [
  {
    id: "studio",
    label: "Open the studio",
    hint: "Upload a video or paste a YouTube link",
    icon: LayoutGrid,
    run: (router: ReturnType<typeof useRouter>) => router.push("/studio"),
  },
  {
    id: "upload",
    label: "New upload",
    hint: "Jump straight to the dropzone",
    icon: Upload,
    run: (router: ReturnType<typeof useRouter>) => router.push("/studio#upload"),
  },
  {
    id: "home",
    label: "Go to landing page",
    hint: "Features, comparison, FAQ",
    icon: Home,
    run: (router: ReturnType<typeof useRouter>) => router.push("/"),
  },
  {
    id: "features",
    label: "See what beats Opus Clip",
    hint: "Virality engine, smart reframe, thumbnail studio",
    icon: Sparkles,
    run: (router: ReturnType<typeof useRouter>) => router.push("/#features"),
  },
  {
    id: "docs",
    label: "Read the quickstart",
    hint: "docker compose up → everything runs",
    icon: FileVideo,
    run: (router: ReturnType<typeof useRouter>) => router.push("/#how"),
  },
];

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return ACTIONS;
    return ACTIONS.filter(
      (action) =>
        action.label.toLowerCase().includes(value) || action.hint.toLowerCase().includes(value),
    );
  }, [query]);

  useEffect(() => {
    if (open) {
      previousFocus.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setActive(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
    previousFocus.current?.focus?.();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onOpenChange(false);
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((index) => Math.min(filtered.length - 1, index + 1));
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((index) => Math.max(0, index - 1));
      }
      if (event.key === "Tab") {
        const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        const focusable = nodes ? Array.from(nodes).filter((node) => node.offsetParent !== null) : [];
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      if (event.key === "Enter" && filtered[active]) {
        event.preventDefault();
        onOpenChange(false);
        filtered[active].run(router);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, active, onOpenChange, router]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-sm"
          onClick={() => onOpenChange(false)}
          role="presentation"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="glass-strong w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl shadow-black/60"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-4">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                placeholder="Search actions…"
                className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                aria-label="Search commands"
              />
              <kbd className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                ESC
              </kbd>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No action matches “{query}”.
                </p>
              ) : (
                filtered.map((action, index) => (
                  <button
                    key={action.id}
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      onOpenChange(false);
                      action.run(router);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                      index === active ? "bg-white/[0.08]" : "hover:bg-white/[0.04]",
                    )}
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.04]">
                      <action.icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{action.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {action.hint}
                      </span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                ))
              )}
            </div>
            <div className="flex items-center justify-between border-t border-white/10 px-4 py-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Command className="h-3 w-3" /> K to toggle
              </span>
              <span>↑ ↓ to move · ↵ to run</span>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
