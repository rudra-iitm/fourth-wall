# LiveLearn Architecture

LiveLearn watches the transcript of the YouTube video the user is watching, detects the concept being taught in the current segment, and materializes a matching interactive widget natively below the player.

## Component map

```
┌────────────────────────────── YouTube watch page ──────────────────────────────┐
│                                                                                │
│  main world (page context)              isolated world (content script)        │
│  ┌──────────────────────┐   postMessage  ┌──────────────────────────────────┐  │
│  │ page-bridge.js       │ ─────────────▶ │ content script                   │  │
│  │ reads player response│                │  · TranscriptClock (video time)  │  │
│  │ from #movie_player   │                │  · SlidingWindow builder         │  │
│  └──────────────────────┘                │  · DetectionScheduler            │  │
│                                          │    (debounce, hysteresis, gate)  │  │
│                                          │  · InjectionController (#below)  │  │
│                                          │  · WidgetSurface (Shadow DOM)    │  │
│                                          │  · Widget registry + 3 widgets   │  │
│                                          └───────────────┬──────────────────┘  │
└──────────────────────────────────────────────────────────┼─────────────────────┘
                                        chrome.runtime.sendMessage
                                                           │
                                          ┌────────────────▼─────────────────┐
                                          │ service worker                   │
                                          │  · backend HTTP client           │
                                          │  · per-video+segment LRU cache   │
                                          │  · request coalescing            │
                                          └────────────────┬─────────────────┘
                                                     HTTP POST
                                                           │
                                          ┌────────────────▼─────────────────┐
                                          │ backend (Fastify, apps/backend)  │
                                          │  POST /v1/concepts:detect        │
                                          │  GET  /healthz   GET /v1/config  │
                                          │  · zod validation                │
                                          │  · LRU cache (videoId+segment)   │
                                          │  · rate limiting                 │
                                          │  · Gemini structured output      │
                                          └────────────────┬─────────────────┘
                                                           │
                                                    Gemini API
                                              (gemini-3.5-flash-lite)
```

## MV3 topology

- Content script (isolated world, `document_idle`, watch pages only by URL check): owns everything user-visible — transcript alignment, detection scheduling, injection, widgets. It can `fetch` youtube.com timedtext URLs with page credentials, and can read the `<video>` element directly, so it needs no offscreen document.
- Page-bridge script (main world): the only capability the isolated world lacks is reading page JS globals. The bridge is injected once per navigation, calls `document.getElementById("movie_player").getPlayerResponse()` (falling back to `window.ytInitialPlayerResponse`), extracts `captions.playerCaptionsTracklistRenderer.captionTracks`, and posts `{source: "livelearn", type: "captions"}` with the track list to the isolated world via `window.postMessage`. No other data crosses that boundary, and the bridge never touches the DOM.
- Service worker: stateless request broker. Owns the backend base URL, an in-memory LRU of detection results keyed `videoId:segmentIndex`, and coalesces identical in-flight requests. Network lives here so the content script survives backend latency and the cache survives SPA navigations within a session.
- Offscreen document: not needed — no audio capture, no DOM parsing outside the page, no clipboard.

Message contracts (all typed in `shared/messages.ts`):

- page → content: `{source, type: "captions", tracks, videoId}`
- content → worker: `{type: "detect", videoId, segmentIndex, windowText, durationHint}`
- worker → content: `{type: "detection", spec | null, cached}`

## Transcript acquisition

1. Primary: caption tracks from the player response (via the page bridge). Pick the first `kind != "asr"` English track, else ASR English, else the first track. Fetch `baseUrl + "&fmt=json3"` from the content script (same-origin fetch with cookies). The json3 payload gives `events[].tStartMs/dDurationMs/segs[].utf8` — exact cue timing.
2. Fallback: if the track list is empty or the fetch fails, open nothing. A future fallback could scrape the transcript panel DOM, but a failed acquisition must always degrade to "no widget", never break the page.
3. Alignment: a 500 ms `setInterval` poll of `video.currentTime` (cheap, robust against `timeupdate` throttling in background tabs; paused when the tab is hidden via `visibilitychange`). The active window is all cues intersecting `[t - 45 s, t]`.

Videos without captions: the pipeline never schedules a detection; nothing is injected.

## SPA navigation

- `yt-navigate-finish` (fired by the YouTube app after every SPA route change) is the primary signal; `yt-page-data-updated` is a belt-and-braces secondary.
- Watch → non-watch: full teardown (widget destroyed, observers disconnected, transcript state cleared).
- Watch → watch (videoId change): teardown + re-init, including re-injecting the page bridge request for the new player response.
- Defensive fallback: if the container is removed by a YouTube re-render (detected via `isConnected` checks on the poll tick plus a MutationObserver on `ytd-watch-flexy`), the surface re-mounts idempotently. A single `#livelearn-host` id guarantees no duplicates.

## Native injection strategy

- Target: `#below` inside `ytd-watch-flexy` — the column that holds the description and comments. The surface is inserted before `ytd-comments` / after `#description`, resolved by a prioritized selector list:
  1. `ytd-watch-flexy #below ytd-comments` → insert before
  2. `ytd-watch-flexy #below #comments` → insert before
  3. `ytd-watch-flexy #below` → append
  4. retry via MutationObserver until one resolves (watch pages render lazily)
- Shadow DOM (`mode: open`) isolates widget styles from YouTube and vice versa. YouTube's `--yt-spec-*` custom properties are defined on `html`, so they inherit through the shadow boundary: the panel styles use `var(--yt-spec-base-background)`, `--yt-spec-text-primary`, `--yt-spec-text-secondary`, `--yt-spec-10-percent-layer`, `--yt-spec-badge-chip-background` with sane fallbacks, making dark/light automatic.
- Typography: `font-family: "Roboto", "Arial", sans-serif`, 1.2rem/1.4rem sizes matching YouTube metadata rows; 12 px border radius matching current YouTube cards; 8 px spacing rhythm.
- Theme reactivity: a MutationObserver on `<html>`'s `dark` attribute re-applies the theme class live.
- Materialization: the host animates `grid-template-rows: 0fr → 1fr` plus opacity/translate over 320 ms with `cubic-bezier(0.05, 0, 0, 1)` (YouTube's decelerate curve). Dismissal reverses it.

## Latency budget (concept boundary → visible widget, target < 2.5 s)

| Stage | Budget |
| --- | --- |
| Window poll granularity | ≤ 500 ms |
| Debounce before detect call | 300 ms |
| Worker cache hit | ~0 ms (returns instantly) |
| Backend + Gemini structured call | ~1.0–1.6 s |
| Widget mount + animation start | < 50 ms |

Techniques: sliding windows advance every 15 s of video time (segment index = floor(t / 15)), so detections are cacheable per `videoId:segment` at both worker and backend; the widget shell mounts immediately on spec arrival while params apply synchronously (specs are small, no streaming needed at this payload size — structured output arrives in one chunk from flash-lite in ~1 s); seeking backward hits the worker LRU and re-materializes with zero network. Prewarm: when playback crosses 60 % of the current segment, the next segment's window (transcript is known ahead of time) is speculatively detected and cached.

## Detection stability (gating + hysteresis)

- Confidence gate: default 0.7 (backend `minConfidence` in `/v1/config`, overridable).
- Dwell: a mounted widget stays ≥ 20 s before it may be replaced by a different type.
- Consistency: switching types requires the new type to win 2 consecutive windows.
- Same-type updates: new params for the same widget type apply in place via `update()` — no re-materialization, no flicker.

## Widget plugin architecture

`shared/widgets/types.ts`:

```ts
interface WidgetModule {
  id: WidgetType;
  title: string;
  mount(container: HTMLElement, params: WidgetParams, theme: Theme): void;
  update(params: WidgetParams): void;
  setTheme(theme: Theme): void;
  destroy(): void;
}
```

The registry maps `widgetType → () => WidgetModule`. The surface asks the registry for the module named in the backend spec and drives its lifecycle. Adding a widget = one new module file + one registry entry + one params schema on the backend. Widgets are vanilla TS + canvas/SVG, no runtime dependencies, and pause their animation loops when `document.hidden` or dismissed.

## Backend

Node 24 + TypeScript + Fastify 5. Rationale: the repo is already a TypeScript/pnpm monorepo, so one language and one toolchain end to end; Fastify has first-class JSON-schema validation, tiny overhead, and trivially embeds into vitest for tests; the official `@google/genai` SDK is TypeScript-native. Python/FastAPI would add a second runtime for no capability gain.

### Endpoints

- `POST /v1/concepts:detect` — body `{videoId, segmentIndex, windowText, title?}` → `{spec: {concept, confidence, widgetType, params, segmentStart, segmentEnd} | null, cached}`. Detection and widget-spec generation are one Gemini call (single flash-lite request keeps p50 ≈ 1 s; a second call would double latency for no quality gain — see DECISIONS.md).
- `GET /healthz` — `{ok, uptime, mode}`.
- `GET /v1/config` — `{minConfidence, dwellSeconds, segmentSeconds, consistencyWindows}`.
- `POST /v1/telemetry` — accepts `{event, widgetType?}` counters only; no PII, fire-and-forget.

### Robustness

- zod parses every request body and every Gemini response; a response failing validation is retried once with a repair prompt, then degrades to `{spec: null}`.
- LRU cache (500 entries, 6 h TTL) keyed `videoId:segmentIndex`; `Cache-Control` headers let the worker honor TTLs.
- Per-IP token-bucket rate limit (60 req/min) via `@fastify/rate-limit`.
- 8 s AbortController timeout on Gemini calls; any Gemini failure → `{spec: null}`, HTTP 200. The extension never sees a 5xx for a model problem.
- CORS restricted to `chrome-extension://` origins.
- `GEMINI_MOCK=1` swaps the Gemini client for a deterministic keyword-based classifier so the full stack runs offline and tests are hermetic.

### Gemini call shape

`gemini-3.5-flash-lite`, `responseMimeType: application/json`, `responseSchema` enforcing `{concept, confidence, widgetType ∈ {pendulum, flexbox, neuralnet, none}, params}` with per-widget param objects (numeric ranges validated server-side by zod afterwards). `thinkingConfig: {thinkingBudget: 0}` — classification needs no reasoning tokens and this halves latency.
