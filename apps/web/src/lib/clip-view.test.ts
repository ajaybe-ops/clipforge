import { describe, expect, it } from "vitest";
import type { ClipDTO, ProjectDTO } from "@clipforge/shared";
import {
  clipCountCopy,
  clipStatusLabel,
  coverThumbnail,
  displayedProgress,
  macroIndex,
  projectStatusLabel,
  projectStatusVariant,
  scoreGrade,
  stageRank,
  stepState,
  thumbnailCtr,
} from "./clip-view";

function project(overrides: Partial<ProjectDTO> = {}): ProjectDTO {
  return {
    id: "00000000-0000-0000-0000-000000000002",
    title: "Test project",
    status: "processing",
    stage: "transcribing",
    progress: 42,
    sourceType: "upload",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function clip(overrides: Partial<ClipDTO> = {}): ClipDTO {
  return {
    id: "00000000-0000-0000-0000-000000000003",
    projectId: "00000000-0000-0000-0000-000000000002",
    rank: 1,
    title: "A clip",
    hookLine: "Hook",
    transcriptText: "Body",
    startSeconds: 0,
    endSeconds: 30,
    durationSeconds: 30,
    viralityScore: 84,
    scores: { hook: 90, emotion: 70, quotability: 80, retention: 75, shareability: 85, overall: 84 },
    reasoning: "Because",
    status: "ready",
    captionStyle: "hormozi",
    exportPreset: "tiktok",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("stage mapping", () => {
  it("orders known stages and tolerates unknown ones", () => {
    expect(stageRank("created")).toBe(0);
    expect(stageRank("transcribing")).toBeGreaterThan(stageRank("uploaded"));
    expect(stageRank("done")).toBeGreaterThan(stageRank("thumbnailing"));
    expect(stageRank("something-new")).toBe(-1);
    expect(stageRank(null)).toBe(-1);
  });

  it("does not pretend a legacy failed row reached rendering", () => {
    expect(stageRank("failed")).toBe(0);
    expect(macroIndex("failed")).toBe(0);
    expect(stepState("failed", "failed", 0)).toBe("failed");
    expect(stepState("failed", "failed", 2)).toBe("pending");
  });

  it("maps fine-grained stages onto macro steps", () => {
    expect(macroIndex("created")).toBe(0);
    expect(macroIndex("queued")).toBe(0);
    expect(macroIndex("transcribed")).toBe(1);
    expect(macroIndex("detecting")).toBe(1);
    expect(macroIndex("rendering")).toBe(2);
    expect(macroIndex("thumbnailing")).toBe(3);
    expect(macroIndex("done")).toBe(4);
  });
});

describe("pipeline steps", () => {
  it("marks completed, active and pending work", () => {
    expect(stepState("rendering", "processing", 0)).toBe("done");
    expect(stepState("rendering", "processing", 2)).toBe("active");
    expect(stepState("rendering", "processing", 4)).toBe("pending");
  });

  it("marks everything done when the project is ready", () => {
    for (let index = 0; index < 5; index += 1) {
      expect(stepState("done", "ready", index)).toBe("done");
    }
  });

  it("pins the failure to the current macro step", () => {
    expect(stepState("rendering", "failed", 0)).toBe("done");
    expect(stepState("rendering", "failed", 2)).toBe("failed");
    expect(stepState("rendering", "failed", 4)).toBe("pending");
  });

  it("keeps drafts pending", () => {
    expect(stepState("created", "draft", 0)).toBe("pending");
  });
});

describe("project presentation", () => {
  it("labels statuses and picks sensible badge tones", () => {
    expect(projectStatusLabel("processing")).toBe("Processing");
    expect(projectStatusVariant("ready")).toBe("success");
    expect(projectStatusVariant("failed")).toBe("danger");
    expect(projectStatusVariant("queued")).toBe("warning");
  });

  it("reports progress with ready as 100 and clamps the rest", () => {
    expect(displayedProgress(project({ status: "ready", progress: 12 }))).toBe(100);
    expect(displayedProgress(project({ status: "processing", progress: 142 }))).toBe(100);
    expect(displayedProgress(project({ status: "processing", progress: -8 }))).toBe(0);
  });

  it("describes clip counts for every phase", () => {
    expect(clipCountCopy(project({ totalClips: 0 }))).toMatch(/waiting/i);
    expect(clipCountCopy(project({ totalClips: 6, readyClips: 2 }))).toBe("2 of 6 ready");
    expect(clipCountCopy(project({ totalClips: 6, readyClips: 6 }))).toBe("6 clips ready");
  });

  it("grades scores", () => {
    expect(scoreGrade(95)).toBe("Exceptional");
    expect(scoreGrade(80)).toBe("Strong");
    expect(scoreGrade(61)).toBe("Worth editing");
    expect(scoreGrade(10)).toBe("Experimental");
  });
});

describe("clip presentation", () => {
  it("falls back to the first thumbnail and handles empty lists", () => {
    expect(coverThumbnail(clip({ thumbnailUrls: ["a", "b"], selectedThumbnail: 1 }))).toBe("b");
    expect(coverThumbnail(clip({ thumbnailUrls: ["a"], selectedThumbnail: 2 }))).toBe("a");
    expect(coverThumbnail(clip({ thumbnailUrls: [] }))).toBeNull();
  });

  it("formats A/B click-through rates", () => {
    expect(thumbnailCtr(0, 0)).toBe("0%");
    expect(thumbnailCtr(50, 5)).toBe("10%");
  });

  it("labels clip states", () => {
    expect(clipStatusLabel("pending")).toBe("Queued");
    expect(clipStatusLabel("rendering")).toBe("Rendering");
    expect(clipStatusLabel("ready")).toBe("Ready");
  });
});
