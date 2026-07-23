import type { WorkerRequest, WorkerResponse } from "../shared/messages.js";
import type { DetectionConfig, WidgetSpec } from "../shared/spec.js";
import type { TranscriptStore } from "./transcript.js";

const TICK_MS = 500;
const DEBOUNCE_MS = 300;
const LOOKBACK_SECONDS = 45;
const MIN_WINDOW_CHARS = 12;
const SEEK_JUMP_SECONDS = 2.5;
const SCAN_INTERVAL_MS = 8000;
const SCAN_MAX_SEGMENTS = 90;
const SCAN_WARMUP_MS = 12000;
const SCAN_YIELD_MS = 3000;

export interface TimelineEntry {
  segment: number;
  type: WidgetSpec["widgetType"] | null;
}

export interface SchedulerCallbacks {
  onMaterialize(spec: WidgetSpec): void;
  onUpdate(spec: WidgetSpec): void;
  onTimeline?(entries: TimelineEntry[], totalSegments: number): void;
  onProgress?(fraction: number): void;
}

export interface SchedulerContext {
  videoId: string;
  title: string | null;
  video: HTMLVideoElement;
  transcript: TranscriptStore;
  config: DetectionConfig;
}

function isAdShowing(): boolean {
  return document.getElementById("movie_player")?.classList.contains("ad-showing") ?? false;
}

export class DetectionScheduler {
  private timer = 0;
  private scanTimer = 0;
  private debounceTimer = 0;
  private lastSegment = -1;
  private lastVideoTime = -1;
  private seekPending = false;
  private readonly scanned = new Set<number>();
  private readonly timeline = new Map<number, WidgetSpec["widgetType"] | null>();
  private startedAt = 0;
  private lastLiveDetectAt = 0;
  private mountedType: WidgetSpec["widgetType"] | null = null;
  private mountedAt = 0;
  private candidateType: WidgetSpec["widgetType"] | null = null;
  private candidateStreak = 0;
  private readonly suppressed = new Set<WidgetSpec["widgetType"]>();
  private disposed = false;

  constructor(
    private readonly context: SchedulerContext,
    private readonly callbacks: SchedulerCallbacks,
  ) {}

  start(): void {
    this.startedAt = Date.now();
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
    this.scanTimer = window.setInterval(() => this.scanTick(), SCAN_INTERVAL_MS);
    this.tick();
  }

  private tick(): void {
    if (this.disposed || document.hidden || isAdShowing()) return;
    if (!this.context.transcript.hasCues) return;
    const time = this.context.video.currentTime;
    if (this.lastVideoTime >= 0 && Math.abs(time - this.lastVideoTime) > SEEK_JUMP_SECONDS) {
      this.seekPending = true;
    }
    this.lastVideoTime = time;
    const segment = this.segmentFor(time);
    if (segment !== this.lastSegment) {
      this.lastSegment = segment;
      this.scheduleDetection(segment);
    }
    const duration = this.context.transcript.duration;
    if (duration > 0 && this.callbacks.onProgress) {
      this.callbacks.onProgress(Math.min(1, time / duration));
    }
  }

  private totalSegments(): number {
    return Math.max(
      1,
      Math.ceil(this.context.transcript.duration / this.context.config.segmentSeconds),
    );
  }

  private recordTimeline(segment: number, spec: WidgetSpec | null): void {
    const type =
      spec && spec.confidence >= this.context.config.minConfidence ? spec.widgetType : null;
    if (this.timeline.get(segment) === type) return;
    this.timeline.set(segment, type);
    if (!this.callbacks.onTimeline) return;
    const entries = [...this.timeline.entries()]
      .map(([entrySegment, entryType]) => ({ segment: entrySegment, type: entryType }))
      .sort((a, b) => a.segment - b.segment);
    this.callbacks.onTimeline(entries, this.totalSegments());
  }

  private scanTick(): void {
    if (this.disposed || document.hidden) return;
    if (!this.context.transcript.hasCues) return;
    if (Date.now() - this.startedAt < SCAN_WARMUP_MS) return;
    if (Date.now() - this.lastLiveDetectAt < SCAN_YIELD_MS) return;
    const totalSegments = Math.min(
      SCAN_MAX_SEGMENTS,
      Math.ceil(this.context.transcript.duration / this.context.config.segmentSeconds),
    );
    const current = this.segmentFor(this.context.video.currentTime);
    for (let offset = 0; offset < totalSegments; offset += 1) {
      const segment = (current + 1 + offset) % totalSegments;
      if (this.scanned.has(segment)) continue;
      this.scanned.add(segment);
      void this.detect(segment, false);
      return;
    }
    window.clearInterval(this.scanTimer);
  }

  private segmentFor(time: number): number {
    return Math.max(0, Math.floor(time / this.context.config.segmentSeconds));
  }

  private windowFor(segment: number): string {
    const segmentSeconds = this.context.config.segmentSeconds;
    const end = (segment + 1) * segmentSeconds;
    return this.context.transcript.windowTextForRange(Math.max(0, end - LOOKBACK_SECONDS), end);
  }

  private scheduleDetection(segment: number): void {
    window.clearTimeout(this.debounceTimer);
    this.debounceTimer = window.setTimeout(() => {
      void this.detect(segment, true);
    }, DEBOUNCE_MS);
  }

  private async detect(segment: number, applyToUi: boolean): Promise<void> {
    const windowText = this.windowFor(segment);
    if (windowText.length < MIN_WINDOW_CHARS) return;
    if (applyToUi) this.lastLiveDetectAt = Date.now();
    this.scanned.add(segment);
    const request: WorkerRequest = {
      type: "detect",
      videoId: this.context.videoId,
      segmentIndex: segment,
      windowText,
      title: this.context.title ?? undefined,
    };
    let response: WorkerResponse | undefined;
    try {
      response = (await chrome.runtime.sendMessage(request)) as WorkerResponse | undefined;
    } catch {
      return;
    }
    if (this.disposed) return;
    if (!response || response.type !== "detection") return;
    this.recordTimeline(segment, response.spec);
    if (!applyToUi) return;
    if (Math.abs(this.segmentFor(this.context.video.currentTime) - segment) > 1) return;
    this.apply(response.spec);
  }

  private apply(spec: WidgetSpec | null): void {
    const wasSeek = this.seekPending;
    this.seekPending = false;
    if (!spec || spec.confidence < this.context.config.minConfidence) {
      this.candidateType = null;
      this.candidateStreak = 0;
      return;
    }
    if (this.suppressed.has(spec.widgetType)) return;
    if (wasSeek && this.mountedType !== null && spec.widgetType !== this.mountedType) {
      this.mountedType = spec.widgetType;
      this.mountedAt = Date.now();
      this.candidateType = null;
      this.candidateStreak = 0;
      this.callbacks.onMaterialize(spec);
      return;
    }
    if (this.mountedType === null) {
      this.mountedType = spec.widgetType;
      this.mountedAt = Date.now();
      this.candidateType = null;
      this.candidateStreak = 0;
      this.callbacks.onMaterialize(spec);
      return;
    }
    if (spec.widgetType === this.mountedType) {
      this.candidateType = null;
      this.candidateStreak = 0;
      this.callbacks.onUpdate(spec);
      return;
    }
    if (spec.widgetType === this.candidateType) {
      this.candidateStreak += 1;
    } else {
      this.candidateType = spec.widgetType;
      this.candidateStreak = 1;
    }
    const dwellMs = this.context.config.dwellSeconds * 1000;
    if (
      this.candidateStreak >= this.context.config.consistencyWindows &&
      Date.now() - this.mountedAt >= dwellMs
    ) {
      this.mountedType = spec.widgetType;
      this.mountedAt = Date.now();
      this.candidateType = null;
      this.candidateStreak = 0;
      this.callbacks.onMaterialize(spec);
    }
  }

  notifyDismissed(type: WidgetSpec["widgetType"]): void {
    this.suppressed.add(type);
    this.mountedType = null;
    this.candidateType = null;
    this.candidateStreak = 0;
  }

  dispose(): void {
    this.disposed = true;
    window.clearInterval(this.timer);
    window.clearInterval(this.scanTimer);
    window.clearTimeout(this.debounceTimer);
  }
}
