"use client";

import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { FileVideo, Film, RotateCcw, UploadCloud } from "lucide-react";
import { MAX_UPLOAD_BYTES, formatBytes, isSupportedVideoFile } from "@clipforge/shared";
import { cn } from "@/lib/utils";

interface UploadZoneProps {
  file: File | null;
  onFile: (file: File | null) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

export function UploadZone({ file, onFile, onError, disabled }: UploadZoneProps) {
  const onDrop = useCallback(
    (accepted: File[]) => {
      const next = accepted[0];
      if (!next) return;
      if (!isSupportedVideoFile(next.name)) {
        onError("Supported formats: MP4, MOV, MKV, M4V, WebM, AVI.");
        return;
      }
      onError("");
      onFile(next);
    },
    [onError, onFile],
  );

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: {
      "video/mp4": [".mp4", ".m4v"],
      "video/quicktime": [".mov"],
      "video/x-matroska": [".mkv"],
      "video/webm": [".webm"],
      "video/x-msvideo": [".avi"],
    },
    multiple: false,
    maxSize: MAX_UPLOAD_BYTES,
    disabled,
    onDropRejected: (rejections) => {
      const reason = rejections[0]?.errors[0]?.code;
      if (reason === "file-too-large") {
        onError(`That file is over the ${formatBytes(MAX_UPLOAD_BYTES)} limit. Trim it or use a YouTube URL.`);
      } else {
        onError("That file could not be accepted. Try MP4, MOV, MKV, M4V, WebM or AVI.");
      }
    },
  });

  if (file) {
    return (
      <div className="rounded-2xl border border-white/[0.1] bg-white/[0.025] p-5">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-500/25 to-fuchsia-500/15 text-fuchsia-200">
            <FileVideo className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatBytes(file.size)} · {file.type || "video"}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onFile(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" />
                Choose another
              </button>
              <span className="text-[11px] text-muted-foreground">
                Stays on your machine.
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      {...getRootProps()}
      className={cn(
        "group relative flex min-h-[220px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center transition-all",
        "border-white/[0.14] bg-white/[0.02] hover:border-fuchsia-400/40 hover:bg-white/[0.035]",
        isDragActive && "border-fuchsia-400/70 bg-fuchsia-500/[0.06]",
        isDragReject && "border-red-400/60 bg-red-500/[0.06]",
        disabled && "pointer-events-none opacity-60",
      )}
    >
      <input {...getInputProps()} aria-label="Upload a video file" />
      <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        <span className="absolute left-1/2 top-1/2 h-32 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fuchsia-500/10 blur-2xl transition-opacity group-hover:opacity-80" />
      </span>
      <span className="relative grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.05] shadow-xl shadow-black/30">
        <UploadCloud className="h-6 w-6 text-fuchsia-200" />
      </span>
      <p className="relative mt-4 text-sm font-medium">
        {isDragActive ? "Drop it — we will take it from here" : "Drop a long video here"}
      </p>
      <p className="relative mt-1.5 max-w-sm text-xs leading-5 text-muted-foreground">
        MP4, MOV, MKV, M4V, WebM or AVI up to {formatBytes(MAX_UPLOAD_BYTES)} and 2 hours.
        Nothing leaves this machine.
      </p>
      <span className="relative mt-4 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-muted-foreground">
        <Film className="h-3.5 w-3.5" />
        or click to browse
      </span>
    </div>
  );
}
