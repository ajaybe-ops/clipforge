import type { ProjectDTO } from "@clipforge/shared";
import {
  Captions,
  CheckCircle2,
  Circle,
  Flame,
  Image as ImageIcon,
  Loader2,
  Scissors,
  XCircle,
} from "lucide-react";
import { Progress } from "@clipforge/ui";
import {
  PIPELINE_STEPS,
  displayedProgress,
  progressCopy,
  stepState,
  type StepState,
} from "@/lib/clip-view";
import { cn } from "@/lib/utils";

const STEP_ICONS = [Captions, Flame, Scissors, ImageIcon, CheckCircle2];

function StepIcon({ state, index }: { state: StepState; index: number }) {
  const Icon = STEP_ICONS[index] ?? Circle;
  if (state === "done") {
    return <CheckCircle2 className="h-4 w-4 text-emerald-300" />;
  }
  if (state === "active") {
    return <Loader2 className="h-4 w-4 animate-spin text-fuchsia-300" />;
  }
  if (state === "failed") {
    return <XCircle className="h-4 w-4 text-red-300" />;
  }
  return <Icon className="h-4 w-4 text-muted-foreground/50" />;
}

export function PipelineStatus({ project }: { project: ProjectDTO }) {
  const progress = displayedProgress(project);

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              project.status === "ready"
                ? "bg-emerald-400"
                : project.status === "failed"
                  ? "bg-red-400"
                  : "animate-pulse bg-fuchsia-400",
            )}
          />
          <span className="capitalize text-muted-foreground">{progressCopy(project)}</span>
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">{progress}%</span>
      </div>
      <Progress
        value={progress}
        className="mt-2 h-1.5"
        indicatorClassName={
          project.status === "failed"
            ? "bg-gradient-to-r from-red-500 to-red-400"
            : project.status === "ready"
              ? "bg-gradient-to-r from-emerald-500 to-emerald-300"
              : undefined
        }
      />

      <ol className="mt-5 grid grid-cols-5 gap-1">
        {PIPELINE_STEPS.map((step, index) => {
          const state = stepState(project.stage, project.status, index);
          return (
            <li key={step.id} className="relative flex flex-col items-center gap-1.5 text-center">
              {index < PIPELINE_STEPS.length - 1 ? (
                <span
                  className={cn(
                    "absolute left-[calc(50%+14px)] right-[calc(-50%+14px)] top-4 h-px",
                    state === "done" ? "bg-emerald-400/30" : "bg-white/[0.08]",
                  )}
                />
              ) : null}
              <span
                className={cn(
                  "relative z-10 grid h-8 w-8 place-items-center rounded-full border bg-background",
                  state === "done"
                    ? "border-emerald-400/30"
                    : state === "active"
                      ? "border-fuchsia-400/50 shadow-[0_0_18px_rgba(217,70,239,0.25)]"
                      : state === "failed"
                        ? "border-red-400/40"
                        : "border-white/10",
                )}
              >
                <StepIcon state={state} index={index} />
              </span>
              <span
                className={cn(
                  "text-[10px] leading-tight",
                  state === "pending" ? "text-muted-foreground/60" : "text-foreground",
                )}
              >
                {step.label}
              </span>
              <span className="hidden text-[9px] leading-tight text-muted-foreground/60 sm:block">
                {step.hint}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
