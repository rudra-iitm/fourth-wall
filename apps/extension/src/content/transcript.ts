import type { CaptionTrackInfo, WorkerRequest, WorkerResponse } from "../shared/messages.js";

export interface Cue {
  start: number;
  end: number;
  text: string;
}

interface Json3Segment {
  utf8?: string;
}

interface Json3Event {
  tStartMs?: number;
  dDurationMs?: number;
  segs?: Json3Segment[];
}

function pickTrack(tracks: CaptionTrackInfo[]): CaptionTrackInfo | null {
  const english = tracks.filter((t) => t.languageCode.startsWith("en"));
  const manualEnglish = english.find((t) => t.kind !== "asr");
  if (manualEnglish) return manualEnglish;
  if (english[0]) return english[0];
  const manual = tracks.find((t) => t.kind !== "asr");
  return manual ?? tracks[0] ?? null;
}

function parseJson3(payload: unknown): Cue[] {
  const events = (payload as { events?: Json3Event[] })?.events;
  if (!Array.isArray(events)) return [];
  const cues: Cue[] = [];
  for (const event of events) {
    if (typeof event.tStartMs !== "number" || !Array.isArray(event.segs)) continue;
    const text = event.segs
      .map((seg) => seg.utf8 ?? "")
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    const start = event.tStartMs / 1000;
    const duration = (event.dDurationMs ?? 4000) / 1000;
    cues.push({ start, end: start + duration, text });
  }
  return cues;
}

async function requestTracksOnce(expectedVideoId: string): Promise<CaptionTrackInfo[]> {
  try {
    const request: WorkerRequest = { type: "captions" };
    const response = (await chrome.runtime.sendMessage(request)) as WorkerResponse | undefined;
    if (!response || response.type !== "captions") return [];
    if (response.snapshot.videoId && response.snapshot.videoId !== expectedVideoId) return [];
    return response.snapshot.tracks;
  } catch {
    return [];
  }
}

export class TranscriptStore {
  private cues: Cue[] = [];
  private loaded = false;

  get hasCues(): boolean {
    return this.loaded && this.cues.length > 0;
  }

  async load(videoId: string, signal: AbortSignal): Promise<boolean> {
    for (let attempt = 0; attempt < 5 && !signal.aborted; attempt += 1) {
      const tracks = await requestTracksOnce(videoId);
      if (signal.aborted) return false;
      if (tracks.length > 0) {
        const track = pickTrack(tracks);
        if (!track) return false;
        return this.fetchCues(track, signal);
      }
      await new Promise((resolve) => window.setTimeout(resolve, 700 * (attempt + 1)));
    }
    return false;
  }

  private async fetchCues(track: CaptionTrackInfo, signal: AbortSignal): Promise<boolean> {
    try {
      const url = new URL(track.baseUrl, location.origin);
      url.searchParams.set("fmt", "json3");
      const response = await fetch(url.toString(), { credentials: "include", signal });
      if (!response.ok) return false;
      const payload: unknown = await response.json();
      this.cues = parseJson3(payload);
      this.loaded = true;
      return this.cues.length > 0;
    } catch {
      return false;
    }
  }

  windowText(currentTime: number, lookbackSeconds: number): string {
    const from = Math.max(0, currentTime - lookbackSeconds);
    return this.cues
      .filter((cue) => cue.end >= from && cue.start <= currentTime)
      .map((cue) => cue.text)
      .join(" ");
  }

  windowTextForRange(start: number, end: number): string {
    return this.cues
      .filter((cue) => cue.end >= start && cue.start <= end)
      .map((cue) => cue.text)
      .join(" ");
  }

  get duration(): number {
    const last = this.cues[this.cues.length - 1];
    return last ? last.end : 0;
  }

  clear(): void {
    this.cues = [];
    this.loaded = false;
  }
}
