import { FALLBACK_CONFIG, type DetectionConfig, type WidgetSpec, type WidgetType } from "../shared/spec.js";
import type { WorkerRequest, WorkerResponse } from "../shared/messages.js";
import { DetectionScheduler } from "./scheduler.js";
import { WidgetSurface } from "./surface.js";
import { TranscriptStore } from "./transcript.js";
import {
  currentTheme,
  currentVideoId,
  getVideoElement,
  getVideoTitle,
  isImmersive,
  isWatchUrl,
  onSpaNavigation,
  onThemeChange,
  resolveInjectionPoint,
} from "./youtube.js";

const ATTACH_CHECK_MS = 2000;

async function workerRequest(request: WorkerRequest): Promise<WorkerResponse | undefined> {
  try {
    return (await chrome.runtime.sendMessage(request)) as WorkerResponse | undefined;
  } catch {
    return undefined;
  }
}

class Session {
  private readonly abort = new AbortController();
  private readonly transcript = new TranscriptStore();
  private scheduler: DetectionScheduler | null = null;
  private surface: WidgetSurface | null = null;
  private mountObserver: MutationObserver | null = null;
  private attachTimer = 0;
  private materializedAtMs = 0;

  constructor(
    private readonly videoId: string,
    private readonly config: DetectionConfig,
  ) {}

  async start(): Promise<void> {
    const loaded = await this.transcript.load(this.videoId, this.abort.signal);
    if (!loaded || this.abort.signal.aborted) return;
    const video = getVideoElement();
    if (!video) return;
    this.scheduler = new DetectionScheduler(
      {
        videoId: this.videoId,
        title: getVideoTitle(),
        video,
        transcript: this.transcript,
        config: this.config,
      },
      {
        onMaterialize: (spec) => this.materialize(spec),
        onUpdate: (spec) => this.surface?.update(spec),
        onTimeline: (entries, totalSegments) => this.surface?.setTimeline(entries, totalSegments),
        onProgress: (fraction) => this.surface?.setProgress(fraction),
      },
    );
    this.scheduler.start();
  }

  private materialize(spec: WidgetSpec): void {
    if (!this.surface) {
      this.surface = new WidgetSurface(currentTheme(), {
        onDismiss: (type) => this.handleDismiss(type),
        onSeekSegment: (segment) => this.seekToSegment(segment),
      });
      this.attachTimer = window.setInterval(() => this.ensureAttached(), ATTACH_CHECK_MS);
    }
    this.ensureAttached();
    this.surface.setVisible(!isImmersive());
    this.surface.show(spec);
    this.materializedAtMs = performance.now();
    void workerRequest({ type: "telemetry", event: "materialize", widgetType: spec.widgetType });
  }

  private seekToSegment(segment: number): void {
    const video = getVideoElement();
    if (!video) return;
    video.currentTime = segment * this.config.segmentSeconds + 0.2;
    void workerRequest({ type: "telemetry", event: "interact" });
  }

  private handleDismiss(type: WidgetType): void {
    this.scheduler?.notifyDismissed(type);
    this.surface?.setVisible(false);
    void workerRequest({ type: "telemetry", event: "dismiss", widgetType: type });
  }

  private ensureAttached(): void {
    if (!this.surface) return;
    if (this.surface.host.isConnected) return;
    const point = resolveInjectionPoint();
    if (!point) {
      this.startMountObserver();
      return;
    }
    this.stopMountObserver();
    point.parent.insertBefore(this.surface.host, point.anchor);
  }

  private startMountObserver(): void {
    if (this.mountObserver) return;
    this.mountObserver = new MutationObserver(() => this.ensureAttached());
    this.mountObserver.observe(document.body, { childList: true, subtree: true });
  }

  private stopMountObserver(): void {
    this.mountObserver?.disconnect();
    this.mountObserver = null;
  }

  setTheme(theme: "dark" | "light"): void {
    this.surface?.setTheme(theme);
  }

  syncVisibility(): void {
    if (this.surface?.mountedType) this.surface.setVisible(!isImmersive());
  }

  get lastMaterializeMs(): number {
    return this.materializedAtMs;
  }

  dispose(): void {
    this.abort.abort();
    this.scheduler?.dispose();
    this.stopMountObserver();
    window.clearInterval(this.attachTimer);
    this.surface?.destroy();
    this.surface = null;
    this.transcript.clear();
  }
}

export class FourthwallController {
  private session: Session | null = null;
  private sessionVideoId: string | null = null;
  private config: DetectionConfig = FALLBACK_CONFIG;
  private readonly disposers: Array<() => void> = [];

  async start(): Promise<void> {
    const response = await workerRequest({ type: "config" });
    if (response?.type === "config") this.config = response.config;

    this.disposers.push(onSpaNavigation(() => this.sync()));
    this.disposers.push(onThemeChange((theme) => this.session?.setTheme(theme)));

    const onFullscreen = () => this.session?.syncVisibility();
    document.addEventListener("fullscreenchange", onFullscreen);
    this.disposers.push(() => document.removeEventListener("fullscreenchange", onFullscreen));

    this.sync();
  }

  private sync(): void {
    const videoId = isWatchUrl() ? currentVideoId() : null;
    if (videoId === this.sessionVideoId) {
      this.session?.syncVisibility();
      return;
    }
    this.session?.dispose();
    this.session = null;
    this.sessionVideoId = videoId;
    if (!videoId) return;
    this.session = new Session(videoId, this.config);
    void this.session.start();
  }

  dispose(): void {
    this.session?.dispose();
    this.session = null;
    for (const dispose of this.disposers.splice(0)) dispose();
  }
}
