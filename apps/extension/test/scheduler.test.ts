import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DetectionScheduler, type SchedulerContext } from "../src/content/scheduler.js";
import type { DetectionConfig, WidgetSpec, WidgetType } from "../src/shared/spec.js";
import type { TranscriptStore } from "../src/content/transcript.js";

const config: DetectionConfig = {
  minConfidence: 0.7,
  dwellSeconds: 12,
  segmentSeconds: 15,
  consistencyWindows: 2,
};

function specFor(type: WidgetType, segment: number, confidence = 0.9): WidgetSpec {
  return {
    concept: `${type} concept`,
    confidence,
    widgetType: type,
    params: {},
    segmentStart: segment * 15,
    segmentEnd: (segment + 1) * 15,
  } as WidgetSpec;
}

interface Harness {
  scheduler: DetectionScheduler;
  video: { currentTime: number };
  materialized: WidgetSpec[];
  updated: WidgetSpec[];
  requestedSegments: number[];
  playFor(seconds: number): Promise<void>;
}

function makeHarness(
  detectionFor: (segment: number) => WidgetSpec | null,
  durationSeconds = 600,
): Harness {
  const video = { currentTime: 0 };
  const transcript = {
    hasCues: true,
    duration: durationSeconds,
    windowTextForRange: () => "enough transcript text for a detection window",
  } as unknown as TranscriptStore;
  const requestedSegments: number[] = [];
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {
      sendMessage: vi.fn(async (request: { type: string; segmentIndex: number }) => {
        if (request.type !== "detect") return { type: "ack" };
        requestedSegments.push(request.segmentIndex);
        return {
          type: "detection",
          spec: detectionFor(request.segmentIndex),
          cached: false,
        };
      }),
    },
  };
  const materialized: WidgetSpec[] = [];
  const updated: WidgetSpec[] = [];
  const context: SchedulerContext = {
    videoId: "video123",
    title: "Test video",
    video: video as unknown as HTMLVideoElement,
    transcript,
    config,
  };
  const scheduler = new DetectionScheduler(context, {
    onMaterialize: (spec) => materialized.push(spec),
    onUpdate: (spec) => updated.push(spec),
  });
  return {
    scheduler,
    video,
    materialized,
    updated,
    requestedSegments,
    async playFor(seconds: number) {
      const ticks = Math.round(seconds * 2);
      for (let tick = 0; tick < ticks; tick += 1) {
        video.currentTime += 0.5;
        await vi.advanceTimersByTimeAsync(500);
      }
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("detection scheduler", () => {
  it("materializes a confident detection for the current segment", async () => {
    const harness = makeHarness(() => specFor("pendulum", 0));
    harness.scheduler.start();
    await vi.advanceTimersByTimeAsync(900);
    expect(harness.materialized).toHaveLength(1);
    expect(harness.materialized[0]?.widgetType).toBe("pendulum");
    harness.scheduler.dispose();
  });

  it("stays silent below the confidence gate", async () => {
    const harness = makeHarness((segment) => specFor("pendulum", segment, 0.4));
    harness.scheduler.start();
    await harness.playFor(40);
    expect(harness.materialized).toHaveLength(0);
    harness.scheduler.dispose();
  });

  it("swaps to a new concept after consecutive windows and dwell during playback", async () => {
    const harness = makeHarness((segment) =>
      segment < 4 ? specFor("pendulum", segment) : specFor("pulley", segment),
    );
    harness.scheduler.start();
    await harness.playFor(20);
    expect(harness.materialized.map((spec) => spec.widgetType)).toEqual(["pendulum"]);
    await harness.playFor(60);
    expect(harness.materialized.map((spec) => spec.widgetType)).toEqual(["pendulum", "pulley"]);
    harness.scheduler.dispose();
  });

  it("does not thrash on a single disagreeing window", async () => {
    const harness = makeHarness((segment) =>
      segment === 2 ? specFor("waves", segment) : specFor("pendulum", segment),
    );
    harness.scheduler.start();
    await harness.playFor(70);
    expect(harness.materialized.map((spec) => spec.widgetType)).toEqual(["pendulum"]);
    harness.scheduler.dispose();
  });

  it("swaps immediately after a seek to a different concept", async () => {
    const harness = makeHarness((segment) =>
      segment < 10 ? specFor("pendulum", segment) : specFor("projectile", segment),
    );
    harness.scheduler.start();
    await harness.playFor(5);
    expect(harness.materialized.map((spec) => spec.widgetType)).toEqual(["pendulum"]);
    harness.video.currentTime = 300;
    await vi.advanceTimersByTimeAsync(1000);
    expect(harness.materialized.map((spec) => spec.widgetType)).toEqual([
      "pendulum",
      "projectile",
    ]);
    harness.scheduler.dispose();
  });

  it("keeps a dismissed widget type suppressed", async () => {
    const harness = makeHarness((segment) => specFor("pendulum", segment));
    harness.scheduler.start();
    await harness.playFor(5);
    expect(harness.materialized).toHaveLength(1);
    harness.scheduler.notifyDismissed("pendulum");
    await harness.playFor(60);
    expect(harness.materialized).toHaveLength(1);
    harness.scheduler.dispose();
  });

  it("scans the whole timeline in the background so every segment is cached", async () => {
    const harness = makeHarness(() => null, 8 * 15);
    harness.scheduler.start();
    await vi.advanceTimersByTimeAsync(12000 + 8000 * 12);
    const unique = new Set(harness.requestedSegments);
    for (let segment = 0; segment < 8; segment += 1) {
      expect(unique.has(segment)).toBe(true);
    }
    harness.scheduler.dispose();
  });

  it("refreshes params in place when the same concept continues", async () => {
    const harness = makeHarness((segment) => specFor("pendulum", segment));
    harness.scheduler.start();
    await harness.playFor(35);
    expect(harness.materialized).toHaveLength(1);
    expect(harness.updated.length).toBeGreaterThan(0);
    harness.scheduler.dispose();
  });
});
