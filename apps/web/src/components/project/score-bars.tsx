import { SCORE_LABELS, type ScoreBreakdown, scoreToneClasses } from "@clipforge/shared";
import { cn } from "@/lib/utils";

interface ScoreBarsProps {
  scores: ScoreBreakdown;
  compact?: boolean;
  className?: string;
}

const ORDER: Array<keyof ScoreBreakdown> = [
  "hook",
  "emotion",
  "quotability",
  "retention",
  "shareability",
];

export function ScoreBars({ scores, compact, className }: ScoreBarsProps) {
  return (
    <div className={cn("space-y-2.5", compact && "space-y-1.5", className)}>
      {ORDER.map((key) => {
        const value = Math.max(0, Math.min(100, Math.round(scores[key] ?? 0)));
        const meta = SCORE_LABELS[key];
        return (
          <div key={key} className="group" title={meta.hint}>
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  "font-medium text-muted-foreground",
                  compact ? "text-[10px]" : "text-xs",
                )}
              >
                {meta.label}
              </span>
              <span
                className={cn(
                  "rounded border px-1.5 py-0.5 font-mono leading-none",
                  scoreToneClasses(value),
                  compact ? "text-[9px]" : "text-[10px]",
                )}
              >
                {value}
              </span>
            </div>
            <div
              className={cn(
                "mt-1 overflow-hidden rounded-full bg-white/[0.07]",
                compact ? "h-1" : "h-1.5",
              )}
            >
              <div
                className={cn(
                  "h-full rounded-full bg-gradient-to-r transition-[width] duration-700",
                  value >= 80
                    ? "from-orange-400 to-amber-300"
                    : value >= 60
                      ? "from-fuchsia-400 to-violet-400"
                      : "from-sky-400 to-cyan-300",
                )}
                style={{ width: `${value}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
