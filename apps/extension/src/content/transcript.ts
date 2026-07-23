export interface Cue {
  start: number;
  end: number;
  text: string;
}

interface CaptionTrackRaw {
  baseUrl?: string;
  languageCode?: string;
  kind?: string;
}

function pickCaptionTrack(tracks: CaptionTrackRaw[]): CaptionTrackRaw | null {
  const usable = tracks.filter(
    (track) => typeof track.baseUrl === "string" && track.baseUrl.length > 0,
  );
  const english = usable.filter((track) => (track.languageCode ?? "").startsWith("en"));
  const manualEnglish = english.find((track) => track.kind !== "asr");
  if (manualEnglish) return manualEnglish;
  if (english[0]) return english[0];
  const manual = usable.find((track) => track.kind !== "asr");
  return manual ?? usable[0] ?? null;
}

function parseJson3(payload: unknown): Cue[] {
  const events = (payload as { events?: Array<Record<string, unknown>> })?.events;
  if (!Array.isArray(events)) return [];
  const cues: Cue[] = [];
  for (const event of events) {
    const startMs = event.tStartMs;
    const segments = event.segs;
    if (typeof startMs !== "number" || !Array.isArray(segments)) continue;
    const text = segments
      .map((segment) => (segment as { utf8?: string }).utf8 ?? "")
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    const durationMs = typeof event.dDurationMs === "number" ? event.dDurationMs : 4000;
    cues.push({ start: startMs / 1000, end: (startMs + durationMs) / 1000, text });
  }
  return cues;
}

async function fetchTranscriptCues(videoId: string, signal: AbortSignal): Promise<Cue[]> {
  const playerResponse = await fetch("/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "omit",
    signal,
    body: JSON.stringify({
      context: {
        client: {
          clientName: "ANDROID",
          clientVersion: "20.10.38",
          androidSdkVersion: 30,
          hl: "en",
        },
      },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
  });
  if (!playerResponse.ok) return [];
  const payload = (await playerResponse.json()) as {
    videoDetails?: { videoId?: string };
    captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrackRaw[] } };
  };
  if (payload?.videoDetails?.videoId && payload.videoDetails.videoId !== videoId) return [];
  const track = pickCaptionTrack(
    payload?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [],
  );
  if (!track?.baseUrl) return [];
  const url = new URL(track.baseUrl, location.origin);
  url.searchParams.set("fmt", "json3");
  const captionResponse = await fetch(url.toString(), { credentials: "omit", signal });
  if (!captionResponse.ok) return [];
  return parseJson3(await captionResponse.json());
}

export class TranscriptStore {
  private cues: Cue[] = [];
  private loaded = false;

  get hasCues(): boolean {
    return this.loaded && this.cues.length > 0;
  }

  async load(videoId: string, signal: AbortSignal): Promise<boolean> {
    for (let attempt = 0; attempt < 3 && !signal.aborted; attempt += 1) {
      try {
        const cues = await fetchTranscriptCues(videoId, signal);
        if (cues.length > 0) {
          this.cues = cues;
          this.loaded = true;
          return true;
        }
      } catch {
        if (signal.aborted) return false;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 1200 * (attempt + 1)));
    }
    return false;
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
