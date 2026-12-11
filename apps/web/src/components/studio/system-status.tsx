"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Copy,
  Cpu,
  Database,
  Loader2,
  RefreshCw,
  Terminal,
  TriangleAlert,
  UploadCloud,
  WifiOff,
  X,
} from "lucide-react";
import { Button } from "@clipforge/ui";
import { cn } from "@/lib/utils";

const DEV_COMMAND = "pnpm dev:local";
const DOCKER_COMMAND =
  "docker compose --env-file .env -f infra/docker-compose.yml up -d postgres";

type Tone = "amber" | "red";

const toneStyles: Record<
  Tone,
  {
    command: string;
    copy: string;
    label: string;
    icon: string;
  }
> = {
  amber: {
    command: "border-amber-300/15 bg-black/30 text-amber-50/90",
    copy: "border-amber-300/20 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20",
    label: "text-amber-300/50",
    icon: "text-amber-200/70",
  },
  red: {
    command: "border-red-300/15 bg-black/30 text-red-50/90",
    copy: "border-red-300/20 bg-red-500/10 text-red-100 hover:bg-red-500/20",
    label: "text-red-300/50",
    icon: "text-red-200/70",
  },
};

function CopyButton({ value, tone }: { value: string; tone: Tone }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Older/locked-down browsers: fall back to a hidden textarea.
      const area = document.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    setCopied(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  }

  const styles = toneStyles[tone];

  return (
    <button
      type="button"
      onClick={copy}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
        styles.copy,
      )}
      aria-label={copied ? "Copied to clipboard" : `Copy ${value}`}
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Copy"}
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </button>
  );
}

function CommandRow({ command, tone }: { command: string; tone: Tone }) {
  const styles = toneStyles[tone];
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg border px-2.5 py-2 font-mono text-[11.5px] leading-5",
        styles.command,
      )}
    >
      <Terminal className={cn("h-3.5 w-3.5 shrink-0", styles.icon)} />
      <code className="min-w-0 flex-1 truncate">
        <span className={cn("mr-1.5 select-none", styles.label)}>$</span>
        {command}
      </code>
      <CopyButton value={command} tone={tone} />
    </div>
  );
}

function parseDbDetail(detail: string) {
  const code =
    /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|EHOSTUNREACH|EAI_AGAIN/.exec(detail)?.[0] ??
    (/password authentication failed/i.test(detail)
      ? "auth failed"
      : /database .* does not exist/i.test(detail)
        ? "database missing"
        : null);
  const host =
    /\b((?:\d{1,3}\.){3}\d{1,3}:\d{2,5}|localhost:\d{2,5}|[\w.-]+:\d{2,5})\b/.exec(detail)?.[0] ??
    null;
  return { code, host };
}

type RetryState = "idle" | "checking" | "offline" | "online";

export function DatabaseOfflineCard({ detail }: { detail: string }) {
  const router = useRouter();
  const [state, setState] = useState<RetryState>("idle");
  const { code, host } = parseDbDetail(detail);
  const checking = state === "checking";

  async function retry() {
    if (checking) return;
    setState("checking");
    const health = (await fetch("/api/health", { cache: "no-store" })
      .then((response) => response.json())
      .catch(() => null)) as { components?: { database?: string } } | null;

    if (health?.components?.database === "ok") {
      setState("online");
      router.refresh();
      return;
    }
    setState("offline");
  }

  return (
    <section
      aria-labelledby="db-offline-title"
      className="relative mt-8 overflow-hidden rounded-2xl border border-amber-400/25 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(251,191,36,0.12),rgba(251,191,36,0.03)_48%,transparent_78%)]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full bg-amber-400/[0.13] blur-3xl"
      />
      <div className="relative p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="relative mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-amber-300/30 bg-amber-400/10 text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              {state === "online" ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-300" />
              ) : (
                <Database className="h-5 w-5" />
              )}
              <span className="absolute -right-1 -top-1 flex h-3 w-3">
                <span
                  className={cn(
                    "absolute inline-flex h-full w-full rounded-full",
                    state === "online"
                      ? "bg-emerald-400/50"
                      : "animate-ping bg-amber-400/60",
                  )}
                />
                <span
                  className={cn(
                    "relative inline-flex h-3 w-3 rounded-full border-2 border-[#140f08]",
                    state === "online" ? "bg-emerald-400" : "bg-amber-400",
                  )}
                />
              </span>
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="db-offline-title"
                  className="text-base font-semibold tracking-tight text-amber-50"
                >
                  {state === "online" ? "Database reconnected" : "The forge needs its database"}
                </h2>
                {code ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/20 bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-amber-200/90">
                    <WifiOff className="h-2.5 w-2.5" />
                    {code}
                  </span>
                ) : null}
                {host ? (
                  <span className="rounded-full border border-white/10 bg-black/25 px-2 py-0.5 font-mono text-[10px] text-amber-100/60">
                    {host}
                  </span>
                ) : null}
              </div>

              <p className="mt-1.5 max-w-xl text-sm leading-6 text-amber-100/75">
                {state === "online"
                  ? "Postgres is reachable again. Reloading your projects and history…"
                  : "Projects, clips and history live in Postgres, and it isn't reachable right now. You can still explore this page — creating and starting runs resume the moment the connection is back."}
              </p>

              <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                <li className="inline-flex items-center gap-1.5 text-emerald-200/90">
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  Browsing &amp; demo data
                </li>
                <li className="inline-flex items-center gap-1.5 text-amber-100/65">
                  <CircleDashed className="h-3 w-3" />
                  New projects paused
                </li>
                <li className="inline-flex items-center gap-1.5 text-amber-100/65">
                  <CircleDashed className="h-3 w-3" />
                  Rendering paused
                </li>
              </ul>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-1.5 lg:items-end">
            <Button
              variant="outline"
              onClick={retry}
              disabled={checking || state === "online"}
              className="h-9 border-amber-300/30 bg-amber-400/15 px-3 text-xs text-amber-50 hover:bg-amber-400/25 hover:text-amber-50"
            >
              {checking ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking…
                </>
              ) : state === "online" ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                  Connected
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry connection
                </>
              )}
            </Button>
            <p
              aria-live="polite"
              className={cn(
                "text-[11px] leading-4",
                state === "offline"
                  ? "text-amber-200/80"
                  : state === "online"
                    ? "text-emerald-300/90"
                    : "text-amber-100/45",
              )}
            >
              {state === "offline"
                ? "Still unreachable — check the terminal running the stack."
                : state === "online"
                  ? "Connection restored."
                  : "Re-checks /api/health, then reloads this page."}
            </p>
          </div>
        </div>

        <div className="mt-5 border-t border-amber-200/10 pt-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-amber-200/50">
            Start it in one command
          </p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <CommandRow command={DEV_COMMAND} tone="amber" />
            <p className="px-1 text-[11px] leading-4 text-amber-100/50 sm:px-0">
              Postgres + migrations + seed + worker
            </p>
          </div>

          <details className="group mt-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[11px] text-amber-100/60">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3 w-3 text-amber-200/60" />
                Already running Docker Compose?
              </span>
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-2.5">
              <CommandRow command={DOCKER_COMMAND} tone="amber" />
              <p className="mt-1.5 px-1 leading-4">
                Starts only the Postgres service; keep the web app and worker running.
              </p>
            </div>
          </details>

          <details className="group mt-2 rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2 text-[11px] text-amber-100/45">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3 w-3 text-amber-200/50" />
                Technical details
              </span>
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
            </summary>
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md border border-white/[0.05] bg-black/30 p-2.5 font-mono text-[10.5px] leading-4 text-amber-100/55">
              {detail}
            </pre>
          </details>
        </div>
      </div>
    </section>
  );
}

function classifyError(message: string) {
  if (/database|postgres|pg_|econnrefused.*5432/i.test(message)) {
    return {
      title: "The database is offline",
      icon: Database,
      tone: "red" as Tone,
      showDevCommand: true,
      showDockerCommand: true,
    };
  }
  if (/worker|queue|celery|job/i.test(message)) {
    return {
      title: "The worker didn't pick this up",
      icon: Cpu,
      tone: "red" as Tone,
      showDevCommand: true,
      showDockerCommand: false,
    };
  }
  if (/upload|storage|s3/i.test(message)) {
    return {
      title: "Upload failed",
      icon: UploadCloud,
      tone: "red" as Tone,
      showDevCommand: false,
      showDockerCommand: false,
    };
  }
  return {
    title: "Couldn't start this run",
    icon: TriangleAlert,
    tone: "red" as Tone,
    showDevCommand: false,
    showDockerCommand: false,
  };
}

export function ForgeErrorAlert({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  const { title, icon: Icon, tone, showDevCommand, showDockerCommand } =
    classifyError(message);

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="relative overflow-hidden rounded-xl border border-red-400/30 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(248,113,113,0.12),rgba(248,113,113,0.03)_55%,transparent_80%)] p-3.5"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-red-400/25 bg-red-500/10 text-red-200">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-tight text-red-50">{title}</p>
          <p className="mt-0.5 text-xs leading-5 text-red-100/75">{message}</p>

          {showDevCommand ? (
            <div className="mt-2.5 space-y-1.5">
              <CommandRow command={DEV_COMMAND} tone={tone} />
              {showDockerCommand ? (
                <details className="group rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-red-100/60">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                    <span>Using Docker Compose instead?</span>
                    <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-2">
                    <CommandRow command={DOCKER_COMMAND} tone={tone} />
                  </div>
                </details>
              ) : null}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="-mr-0.5 -mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-transparent text-red-200/60 transition-colors hover:border-white/10 hover:bg-white/[0.06] hover:text-red-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
