"use client";

/**
 * ExportModal — the last decision before posting.
 *
 * Intent: one sheet, one question. Choose where it is going so the safe-zone
 * guide matches that platform, confirm the filename, and hand the file to the
 * browser. The platform chips only move the guide: the render is already a
 * fixed 9:16 file, and this modal never pretends to re-encode it. Progress
 * during a batch is a film strip, because a spinner has no place here.
 */

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Download } from "lucide-react";
import {
  EXPORT_PRESETS,
  type ClipDTO,
  type ExportPresetId,
} from "@clipforge/shared";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ProgressFilmStrip } from "@/components/ui/progress-film-strip";

export interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  clips: ClipDTO[];
  single?: ClipDTO | null;
  onExport: (clips: ClipDTO[]) => void;
}

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "clipforge"
  );
}

export function ExportModal({
  open,
  onClose,
  clips,
  single,
  onExport,
}: ExportModalProps) {
  const reduced = useReducedMotion();
  const [presetId, setPresetId] = React.useState<ExportPresetId>("tiktok");
  const [exporting, setExporting] = React.useState(false);
  const [step, setStep] = React.useState(0);

  const targets = React.useMemo(() => {
    if (single) return [single];
    return clips.filter((clip) => clip.status === "ready");
  }, [clips, single]);

  const preset = EXPORT_PRESETS.find((item) => item.id === presetId) ?? EXPORT_PRESETS[0];
  const preview = targets[0] ?? null;
  const poster =
    preview?.thumbnailUrls?.[preview.selectedThumbnail ?? 0] ??
    preview?.thumbnailUrls?.[0] ??
    null;

  const filename = `${slugify(preview?.title ?? "clip")}.mp4`;
  const count = targets.length;

  React.useEffect(() => {
    if (!open) {
      setExporting(false);
      setStep(0);
    }
  }, [open]);

  async function runExport() {
    if (count === 0 || exporting) return;
    setExporting(true);
    setStep(0);
    for (let index = 0; index < targets.length; index += 1) {
      onExport([targets[index]]);
      setStep(index + 1);
      // Let the browser start each download before the next anchor click.
      await new Promise((resolve) => window.setTimeout(resolve, 320));
    }
    await new Promise((resolve) => window.setTimeout(resolve, 500));
    setExporting(false);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ready to post."
      description={
        count > 1
          ? `${count} clips will be handed to your browser one at a time.`
          : "One file, vertical, captions burned in."
      }
      footer={
        exporting ? null : (
          <Button size="lg" className="w-full" onClick={() => void runExport()} disabled={count === 0}>
            <Download className="h-4 w-4" />
            {count === 1 ? "Export 1 clip" : `Export ${count} clips`}
          </Button>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {exporting ? (
          <motion.div
            key="progress"
            initial={reduced ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4 py-2"
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
              Saving {step} / {count}
            </p>
            <ProgressFilmStrip
              value={count === 0 ? 0 : (step / count) * 100}
              segments={Math.max(12, Math.min(24, count * 3))}
              showPercent
              label="Export"
            />
            <p className="font-mono text-[11px] leading-5 text-ink-tertiary">
              Your browser handles the rest. Files land in the downloads folder.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={reduced ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-5"
          >
            <div className="flex gap-4">
              <div className="relative w-[104px] shrink-0 overflow-hidden rounded-frame border border-line bg-inset">
                {poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={poster} alt="" className="aspect-[9/16] w-full object-cover" />
                ) : (
                  <div className="aspect-[9/16] w-full" />
                )}
                <div
                  aria-hidden
                  className="pointer-events-none absolute border border-dashed border-accent/80"
                  style={{
                    top: `${preset.safeZone.top * 100}%`,
                    bottom: `${preset.safeZone.bottom * 100}%`,
                    left: `${preset.safeZone.left * 100}%`,
                    right: `${preset.safeZone.right * 100}%`,
                  }}
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
                  Safe-zone guide
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Platform guide">
                  {EXPORT_PRESETS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={presetId === item.id}
                      onClick={() => setPresetId(item.id)}
                      className={cn(
                        "rounded-[4px] border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors",
                        presetId === item.id
                          ? "border-accent/60 bg-accent/10 text-accent"
                          : "border-line bg-transparent text-ink-tertiary hover:border-line-strong hover:text-ink-secondary",
                      )}
                    >
                      {item.id === "twitter" ? "X" : item.id === "reels" ? "Reels" : item.label.split(" ")[0]}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-4 text-ink-tertiary">
                  {preset.label} · 1080×1920 · max {Math.round(preset.maxSeconds / 60)} min · guide only
                </p>
              </div>
            </div>

            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-tertiary">
                File
              </p>
              <p className="mt-1.5 break-all rounded-md border border-line bg-inset px-2.5 py-2 font-mono text-[11px] text-ink-secondary">
                {filename}
              </p>
              {count > 1 ? (
                <p className="mt-1.5 font-mono text-[10px] text-ink-tertiary">
                  + {count - 1} more files, each named after its cut
                </p>
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}
