import type { CaptionSnapshot, WorkerRequest, WorkerResponse } from "../shared/messages.js";
import { FALLBACK_CONFIG, isWidgetSpec, type DetectionConfig, type WidgetSpec } from "../shared/spec.js";

const BACKEND_BASE = "http://127.0.0.1:8787";
const CACHE_LIMIT = 300;

interface DetectionEntry {
  spec: WidgetSpec | null;
  expiresAt: number;
}

const detectionCache = new Map<string, DetectionEntry>();
const inflight = new Map<string, Promise<DetectionEntry>>();
let configCache: { config: DetectionConfig; expiresAt: number } | null = null;

function cachePut(key: string, entry: DetectionEntry): void {
  detectionCache.delete(key);
  detectionCache.set(key, entry);
  if (detectionCache.size > CACHE_LIMIT) {
    const oldest = detectionCache.keys().next().value;
    if (oldest) detectionCache.delete(oldest);
  }
}

async function fetchDetection(
  request: Extract<WorkerRequest, { type: "detect" }>,
): Promise<DetectionEntry> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${BACKEND_BASE}/v1/concepts:detect`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        videoId: request.videoId,
        segmentIndex: request.segmentIndex,
        windowText: request.windowText,
        title: request.title,
      }),
      signal: controller.signal,
    });
    if (!response.ok) return { spec: null, expiresAt: Date.now() + 30000 };
    const payload: unknown = await response.json();
    const spec = (payload as { spec?: unknown })?.spec;
    const maxAgeMatch = /max-age=(\d+)/.exec(response.headers.get("cache-control") ?? "");
    const ttlMs = maxAgeMatch?.[1] ? Number.parseInt(maxAgeMatch[1], 10) * 1000 : 3600000;
    return {
      spec: isWidgetSpec(spec) ? spec : null,
      expiresAt: Date.now() + ttlMs,
    };
  } catch {
    return { spec: null, expiresAt: Date.now() + 15000 };
  } finally {
    clearTimeout(timer);
  }
}

async function handleDetect(
  request: Extract<WorkerRequest, { type: "detect" }>,
): Promise<WorkerResponse> {
  const key = `${request.videoId}:${request.segmentIndex}`;
  const hit = detectionCache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return { type: "detection", spec: hit.spec, cached: true };
  }
  const pending = inflight.get(key);
  if (pending) {
    const entry = await pending;
    return { type: "detection", spec: entry.spec, cached: true };
  }
  const work = fetchDetection(request);
  inflight.set(key, work);
  try {
    const entry = await work;
    cachePut(key, entry);
    return { type: "detection", spec: entry.spec, cached: false };
  } finally {
    inflight.delete(key);
  }
}

async function handleConfig(): Promise<WorkerResponse> {
  if (configCache && configCache.expiresAt > Date.now()) {
    return { type: "config", config: configCache.config };
  }
  try {
    const response = await fetch(`${BACKEND_BASE}/v1/config`);
    if (response.ok) {
      const payload = (await response.json()) as Partial<DetectionConfig>;
      const config: DetectionConfig = { ...FALLBACK_CONFIG, ...payload };
      configCache = { config, expiresAt: Date.now() + 300000 };
      return { type: "config", config };
    }
  } catch {
    configCache = null;
  }
  return { type: "config", config: FALLBACK_CONFIG };
}

function readCaptionTracksInPage(): CaptionSnapshot {
  interface TrackRaw {
    baseUrl?: string;
    languageCode?: string;
    kind?: string;
  }
  interface PlayerResponseLike {
    videoDetails?: { videoId?: string };
    captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: TrackRaw[] } };
  }
  const player = document.getElementById("movie_player") as
    | (HTMLElement & { getPlayerResponse?: () => PlayerResponseLike | null })
    | null;
  const fromPlayer = player?.getPlayerResponse?.();
  const fromWindow = (window as { ytInitialPlayerResponse?: PlayerResponseLike })
    .ytInitialPlayerResponse;
  const response = fromPlayer?.videoDetails?.videoId ? fromPlayer : (fromWindow ?? fromPlayer);
  const raw = response?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  const tracks = Array.isArray(raw)
    ? raw
        .filter((track) => typeof track.baseUrl === "string" && track.baseUrl.length > 0)
        .map((track) => ({
          baseUrl: track.baseUrl as string,
          languageCode: track.languageCode ?? "",
          kind: track.kind ?? "",
        }))
    : [];
  return { videoId: response?.videoDetails?.videoId ?? null, tracks };
}

async function handleCaptions(sender: chrome.runtime.MessageSender): Promise<WorkerResponse> {
  const tabId = sender.tab?.id;
  if (tabId === undefined) {
    return { type: "captions", snapshot: { videoId: null, tracks: [] } };
  }
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: readCaptionTracksInPage,
    });
    const snapshot = results[0]?.result as CaptionSnapshot | undefined;
    return {
      type: "captions",
      snapshot: snapshot ?? { videoId: null, tracks: [] },
    };
  } catch {
    return { type: "captions", snapshot: { videoId: null, tracks: [] } };
  }
}

function handleTelemetry(request: Extract<WorkerRequest, { type: "telemetry" }>): void {
  void fetch(`${BACKEND_BASE}/v1/telemetry`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ event: request.event, widgetType: request.widgetType }),
  }).catch(() => undefined);
}

chrome.runtime.onMessage.addListener(
  (message: WorkerRequest, sender, sendResponse: (response: WorkerResponse) => void) => {
    if (message.type === "captions") {
      handleCaptions(sender)
        .then(sendResponse)
        .catch(() =>
          sendResponse({ type: "captions", snapshot: { videoId: null, tracks: [] } }),
        );
      return true;
    }
    if (message.type === "detect") {
      handleDetect(message)
        .then(sendResponse)
        .catch(() => sendResponse({ type: "detection", spec: null, cached: false }));
      return true;
    }
    if (message.type === "config") {
      handleConfig()
        .then(sendResponse)
        .catch(() => sendResponse({ type: "config", config: FALLBACK_CONFIG }));
      return true;
    }
    if (message.type === "telemetry") {
      handleTelemetry(message);
      sendResponse({ type: "ack" });
      return false;
    }
    sendResponse({ type: "error", message: "unknown request" });
    return false;
  },
);
