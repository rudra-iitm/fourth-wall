# Fourthwall Architecture

Fourthwall watches the transcript of the YouTube video the user is watching, detects the concept being taught in the current segment, and materializes a matching interactive widget natively below the player.

## Component map

```
┌────────────────────────────── YouTube watch page ──────────────────────────────┐
│                                                                                │
│  isolated world (content script)                                               │
│  ┌──────────────────────────────────────────────────────────────────────────┐  │
│  │  · TranscriptStore  (InnerTube player call + json3 caption fetch)        │  │
│  │  · DetectionScheduler (500 ms clock, debounce, gate, hysteresis, prewarm)│  │
│  │  · Session / FourthwallController (SPA navigation lifecycle)             │  │
│  │  · WidgetSurface (Shadow DOM, native theming, materialize animation)     │  │
│  │  · Widget registry + pendulum / flexbox / neuralnet modules              │  │
│  └───────────────────────────────────┬──────────────────────────────────────┘  │
└──────────────────────────────────────┼─────────────────────────────────────────┘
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

- Content script (isolated world, `document_idle`, watch pages only by URL check): owns everything user-visible — transcript acquisition, detection scheduling, injection, widgets. Content-script fetches to youtube.com are same-origin page requests, so no main-world bridge and no extra permissions are needed.
- Service worker: stateless request broker for the backend. Owns the backend base URL, an in-memory LRU of detection results keyed `videoId:segmentIndex`, and coalesces identical in-flight requests. Network to the backend lives here so the cache survives SPA navigations within a session.
- Main-world script, offscreen document: not needed. An earlier design used a main-world bridge to read `ytInitialPlayerResponse`; it was removed once transcript acquisition moved to InnerTube (below).

Message contracts (all typed in `shared/messages.ts`):

- content → worker: `{type: "detect", videoId, segmentIndex, windowText, title}` / `{type: "config"}` / `{type: "telemetry", event, widgetType}`
- worker → content: `{type: "detection", spec | null, cached}` / `{type: "config", config}` / `{type: "ack"}`

## Transcript acquisition

The web player's own caption URLs (`ytInitialPlayerResponse.captions...baseUrl`, the timedtext endpoint) are now gated by a proof-of-origin token (`pot`); fetching them without it returns HTTP 200 with an empty body, and the transcript-panel API (`get_transcript`) rejects sessions that fail its precondition checks. Both were verified broken empirically before landing on:

1. The content script POSTs `/youtubei/v1/player` with an `ANDROID` client context (same-origin fetch, `credentials: "omit"`). The Android player response returns caption track `baseUrl`s that are not POT-gated.
2. It picks the best track (manual English > ASR English > any manual > any), appends `fmt=json3`, and fetches exact cues: `events[].tStartMs / dDurationMs / segs[].utf8`.
3. Three attempts with backoff; on total failure the session simply never schedules a detection — no widget, never a broken page.
4. Alignment: a 500 ms `setInterval` reads `video.currentTime`; ticks are skipped while `document.hidden` or while the player is showing an ad (`#movie_player.ad-showing`). The canonical window for segment `k` is all cues intersecting `[(k+1)·15 − 45 s, (k+1)·15 s]`, which makes windows deterministic per segment and therefore cacheable and prewarmable.

Videos without captions: the pipeline never schedules a detection; nothing is injected.

## SPA navigation

- `yt-navigate-finish` (fired by the YouTube app after every SPA route change) is the primary signal; `yt-page-data-updated` is a belt-and-braces secondary.
- Watch → non-watch: full teardown (widget destroyed, observers disconnected, transcript state cleared).
- Watch → watch (videoId change): teardown + re-init, including a fresh transcript fetch for the new video.
- Defensive fallback: if the container is removed by a YouTube re-render (detected via `isConnected` checks on the poll tick plus a MutationObserver on `ytd-watch-flexy`), the surface re-mounts idempotently. A single `#fourthwall-host` id guarantees no duplicates.

## Native injection strategy

- Target: `#below` inside `ytd-watch-flexy` — the column that holds the description and comments. The surface is inserted before `ytd-comments` / after `#description`, resolved by a prioritized selector list:
  1. `ytd-watch-flexy #below ytd-comments` → insert before
  2. `ytd-watch-flexy #below #comments` → insert before
  3. `ytd-watch-flexy #below` → append
  4. retry via MutationObserver until one resolves (watch pages render lazily)
- Shadow DOM (`mode: open`) isolates widget styles from YouTube and vice versa. YouTube's `--yt-spec-*` custom properties are defined on `html`, so they inherit through the shadow boundary: the panel styles use `var(--yt-spec-base-background)`, `--yt-spec-text-primary`, `--yt-spec-text-secondary`, `--yt-spec-10-percent-layer`, `--yt-spec-badge-chip-background` with sane fallbacks, making dark/light automatic.
- Typography: `font-family: "Roboto", "Arial", sans-serif`, 1.2rem/1.4rem sizes matching YouTube metadata rows; 12 px border radius matching current YouTube cards; 8 px spacing rhythm.
- Theme reactivity: a MutationObserver on `<html>`'s `dark` attribute re-applies the theme class live.
- Materialization: the host animates `grid-template-rows: 0fr → 1fr` plus opacity/translate/scale over 420 ms with a springy `cubic-bezier(0.34, 1.4, 0.5, 1)` overshoot, header and body staggering in behind it, and a one-shot gradient sheen across the panel's top hairline. Dismissal collapses with a faster ease-in. Concept captions crossfade when the detected concept changes; all motion collapses to simple fades under `prefers-reduced-motion`.

## Latency budget (concept boundary → visible widget, target < 2.5 s)

| Stage | Budget |
| --- | --- |
| Window poll granularity | ≤ 500 ms |
| Debounce before detect call | 300 ms |
| Worker cache hit | ~0 ms (returns instantly) |
| Backend + Gemini structured call | ~1.0–1.6 s |
| Widget mount + animation start | < 50 ms |

Techniques: sliding windows advance every 15 s of video time (segment index = floor(t / 15)), so detections are cacheable per `videoId:segment` at both worker and backend; the widget shell mounts immediately on spec arrival while params apply synchronously (specs are small, no streaming needed at this payload size — structured output arrives in one chunk from flash-lite in ~1 s); seeking backward hits the worker LRU and re-materializes with zero network. Prewarm: when playback crosses 60 % of the current segment, the next segment's window (transcript is known ahead of time) is speculatively detected and cached.

## Detection stability and timeline dynamics

- Confidence gate: default 0.7 (backend `minConfidence` in `/v1/config`, overridable).
- Dwell: a mounted widget stays ≥ 12 s before it may be replaced by a different type.
- Consistency: switching types during linear playback requires the new type to win 2 consecutive windows — a topic change swaps the lab roughly one segment after the speaker moves on, and a single disagreeing window never thrashes the surface.
- Seek fast-path: a jump of more than 2.5 s of video time marks the next detection as authoritative — after an explicit seek the widget for that timestamp materializes immediately, bypassing dwell and consistency (the user's intent is unambiguous).
- Timeline scan: once the transcript loads, a background scanner detects one segment every 2.5 s (up to 120 segments) through the worker and backend caches, so the whole video's concept timeline is warm — seeks land on cached specs and swap instantly with zero network.
- Same-type updates: new params for the same widget type apply in place via `update()` — no re-materialization, no flicker.
- The scheduler's swap/seek/suppression behavior is unit-tested in `apps/extension/test/scheduler.test.ts` with a faked clock and worker.

## Interactive Lab UI framework

Widgets share a reusable component kit in `widgets/lab/` so every current and future simulation gets the same product language:

- `createStage` — hero canvas with a floating HUD layer (glass metric chips with staggered entrances, plus a centered glass action toolbar).
- `parameterCard` / `selectCard` / `parameterGrid` — Material-3-style parameter cards (uppercase label, large tabular value that springs on change, accent-filled slider) laid out in a responsive auto-fit grid.
- `segmentedControl` — radiogroup with an animated sliding thumb, used for presets and enum params.
- `statsPanel` + `AnimatedValue` — live telemetry cells whose numbers interpolate smoothly instead of jumping.
- `energyBar` — animated stacked proportion bar (used for potential/kinetic energy).
- `collapsibleSection` — progressive-disclosure region for advanced controls.
- `iconButton` — 44 px circular Material-icon buttons with ripple, hover elevation and an active (`.on`) state.
- Concept timeline strip — a YouTube-chapters-style bar under the panel header, fed by the background timeline scan: each 15 s segment is colored by the lab it activates, a marker tracks playback live, and clicking a colored chunk seeks the video to that concept.

Glass surfaces use `backdrop-filter: blur(14px) saturate(1.4)` over the simulation, 1 px translucent borders and soft shadows, tuned per theme; all framework motion collapses under `prefers-reduced-motion`.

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

`gemini-3.5-flash-lite`, `responseMimeType: application/json`, `responseSchema` enforcing `{concept, confidence, widgetType ∈ {pendulum, flexbox, neuralnet, none}, params}` with per-widget param objects (numeric ranges validated server-side by zod afterwards, out-of-range values clamped to safe defaults). `temperature: 0` for deterministic classification; measured round trip ≈ 1.0 s. An explicit `thinkingConfig` override was tested and rejected by this model generation, so the default is used.

## Real-browser verification

`tools/e2e/run.mjs` (Playwright, bundled Chromium, `--load-extension`) drives real YouTube watch pages: it verifies materialization of the correct widget per video, native theming in dark and light (toggling the `<html dark>` attribute YouTube itself uses), genuine interactivity (slider keyboard input moving the pendulum period readout, select changes rewriting the generated flexbox CSS, the neural net training with a falling loss), search-driven SPA navigation into another watch page with exactly one host and a fresh widget, and a clean extension console. Screenshots and `results.json` land in `testing-evidence/`. Chromium's default `--enable-automation` flag had to be stripped — YouTube's player refuses playback under it.
