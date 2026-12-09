import { describe, expect, it } from "vitest";

import {
  CAPTION_STYLES,
  EXPORT_PRESETS,
  SCORE_WEIGHTS,
  clamp,
  formatBytes,
  formatDuration,
  getCaptionStyle,
  getExportPreset,
  isSupportedVideoFile,
  scoreTone,
  weightedOverall,
  youtubeVideoId,
} from "./constants";

describe("caption styles", () => {
  it("ships ten presets with unique ids and accents", () => {
    expect(CAPTION_STYLES).toHaveLength(10);
    expect(new Set(CAPTION_STYLES.map((style) => style.id)).size).toBe(10);
    for (const style of CAPTION_STYLES) {
      expect(style.accent).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it("falls back to the first preset for unknown ids", () => {
    expect(getCaptionStyle("does-not-exist")).toBe(CAPTION_STYLES[0]);
    expect(getCaptionStyle("hormozi").id).toBe("hormozi");
  });
});

describe("export presets", () => {
  it("exports every preset at 1080x1920", () => {
    expect(EXPORT_PRESETS).toHaveLength(5);
    for (const preset of EXPORT_PRESETS) {
      expect(preset.width).toBe(1080);
      expect(preset.height).toBe(1920);
      expect(preset.maxSeconds).toBeGreaterThan(0);
    }
  });

  it("falls back to the first preset for unknown ids", () => {
    expect(getExportPreset("unknown")).toBe(EXPORT_PRESETS[0]);
  });
});

describe("scoring", () => {
  it("weights sum to one", () => {
    const total = Object.values(SCORE_WEIGHTS).reduce((sum, value) => sum + value, 0);
    expect(total).toBeCloseTo(1, 5);
  });

  it("computes a weighted overall score", () => {
    const scores = {
      hook: 100,
      emotion: 50,
      quotability: 50,
      retention: 50,
      shareability: 50,
    };
    // 100 * .28 + 50 * .72 = 64
    expect(weightedOverall(scores)).toBe(64);
  });

  it("classifies tones at the documented thresholds", () => {
    expect(scoreTone(80)).toBe("hot");
    expect(scoreTone(79)).toBe("warm");
    expect(scoreTone(60)).toBe("warm");
    expect(scoreTone(59)).toBe("cool");
  });

  it("clamps values into range", () => {
    expect(clamp(-5, 0, 100)).toBe(0);
    expect(clamp(150, 0, 100)).toBe(100);
    expect(clamp(42, 0, 100)).toBe(42);
  });
});

describe("formatting", () => {
  it("formats durations", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(75)).toBe("1:15");
    expect(formatDuration(3 * 3600 + 2 * 60 + 5)).toBe("3:02:05");
  });

  it("formats bytes", () => {
    expect(formatBytes(undefined)).toBe("—");
    expect(formatBytes(0)).toBe("—");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.0 MB");
  });
});

describe("input validation", () => {
  it("extracts YouTube ids from common URL shapes", () => {
    expect(youtubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://www.youtube.com/shorts/abc123XYZ")).toBe("abc123XYZ");
    expect(youtubeVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(youtubeVideoId("not a url")).toBeNull();
  });

  it("accepts supported video extensions case-insensitively", () => {
    expect(isSupportedVideoFile("talk.MP4")).toBe(true);
    expect(isSupportedVideoFile("clip.mov")).toBe(true);
    expect(isSupportedVideoFile("notes.txt")).toBe(false);
  });
});
