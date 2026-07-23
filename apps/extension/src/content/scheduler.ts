import type { WorkerRequest, WorkerResponse } from "../shared/messages.js";
import type { DetectionConfig, WidgetSpec } from "../shared/spec.js";
import type { TranscriptStore } from "./transcript.js";

const TICK_MS = 500;
const DEBOUNCE_MS = 300;
const LOOKBACK_SECONDS = 45;
const MIN_WINDOW_CHARS = 12;

export interface SchedulerCallbacks {
  onMaterialize(spec: WidgetSpec): void;
  onUpdate(spec: WidgetSpec): void;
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
  private debounceTimer = 0;
  private lastSegment = -1;
  private readonly prewarmed = new Set<number>();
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
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  private tick(): void {
    if (this.disposed || document.hidden || isAdShowing()) return;
    if (!this.context.transcript.hasCues) return;
    const segment = this.segmentFor(this.context.video.currentTime);
    if (segment !== this.lastSegment) {
      this.lastSegment = segment;
      this.scheduleDetection(segment);
    }
    this.maybePrewarm(segment);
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

  private maybePrewarm(segment: number): void {
    const segmentSeconds = this.context.config.segmentSeconds;
    const progress = this.context.video.currentTime / segmentSeconds - segment;
    const next = segment + 1;
    if (progress < 0.6 || this.prewarmed.has(next)) return;
    if (next * segmentSeconds >= this.context.transcript.duration) return;
    this.prewarmed.add(next);
    void this.detect(next, false);
  }

  private async detect(segment: number, applyToUi: boolean): Promise<void> {
    const windowText = this.windowFor(segment);
    if (windowText.length < MIN_WINDOW_CHARS) return;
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
    if (this.disposed || !applyToUi) return;
    if (!response || response.type !== "detection") return;
    if (Math.abs(this.segmentFor(this.context.video.currentTime) - segment) > 1) return;
    this.apply(response.spec);
  }

  private apply(spec: WidgetSpec | null): void {
    if (!spec || spec.confidence < this.context.config.minConfidence) {
      this.candidateType = null;
      this.candidateStreak = 0;
      return;
    }
    if (this.suppressed.has(spec.widgetType)) return;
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
    window.clearTimeout(this.debounceTimer);
  }
}
