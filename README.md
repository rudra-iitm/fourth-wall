# Fourthwall

A self-materializing interactive companion for YouTube. While an educational video plays, Fourthwall reads the transcript in real time, detects the concept being taught right now with Gemini, and materializes a matching interactive widget natively below the player — inside YouTube's own layout, in YouTube's own visual language, in both themes.

Watch a pendulum lecture and a live pendulum simulator appears as the tutor starts talking about periods. Drag the bob, change length, mass, gravity and damping, and watch the period readout respond to exactly what was just explained. The concept library covers nine interactive labs, all built on one reusable UI framework:

| Lab | Concept triggers |
| --- | --- |
| Pendulum lab | pendulums, period, simple harmonic motion |
| Atwood machine | pulleys, tension, connected masses |
| Projectile motion | trajectories, launch angle, range |
| Wave studio | wavelength, interference, standing waves |
| Spring oscillator | Hooke's law, mass-spring systems |
| Tangent explorer | derivatives, secants, slopes |
| Sorting visualizer | bubble/insertion/selection/quick sort |
| Flexbox playground | CSS Flexbox layout |
| Neural network trainer | gradient descent, backpropagation |

The playground is timestamp-dynamic: detection follows the video clock segment by segment, so when the lecture moves from pendulums to pulleys the surface swaps labs (with hysteresis so it never flickers), seeking to a different chapter re-materializes the right lab instantly from cache, and a background timeline scan pre-detects the whole video so every timestamp has its concept ready.

## How it works

```
YouTube captions ──▶ sliding transcript window ──▶ Fastify backend ──▶ Gemini structured output
        ▲                    (content script)          (zod, cache,        {concept, confidence,
   InnerTube player                                  rate limit, mock)      widgetType, params}
        │                                                                        │
        └──── widget registry ◀── confidence gate + hysteresis ◀── service worker cache
                   │
        Shadow-DOM surface below the player (native yt-spec theming, springy materialize)
```

- Detection runs on 15 s transcript segments with a 45 s look-back window, cached per `videoId:segment` at both the service worker and the backend, and prewarmed one segment ahead — seeking backward re-reveals instantly with zero API calls.
- A widget only appears above 0.7 confidence, stays at least 20 s, and is only swapped after two consecutive windows agree — no flicker, no thrash.
- Every Gemini response is strict structured output (`responseSchema`) validated with zod; anything invalid degrades to "no widget", never to broken UI.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design and [DECISIONS.md](DECISIONS.md) for the decision log.

## Repository layout

| Path | What |
| --- | --- |
| `apps/extension` | MV3 Chrome extension (Vite + CRXJS, vanilla TS, zero runtime deps) |
| `apps/backend` | Fastify + TypeScript backend with the Gemini classifier |
| `tools/e2e` | Playwright harness driving real YouTube with the unpacked extension |
| `testing-evidence/` | Screenshots + results.json from the real-browser verification |

## Backend

```sh
cd apps/backend
cp .env.example .env
pnpm install
pnpm dev
```

Set `GEMINI_API_KEY` in `apps/backend/.env` (get one from Google AI Studio). Without a key — or with `GEMINI_MOCK=1` — the backend runs a deterministic keyword classifier so the whole stack works offline; the health check reports which mode is active:

```sh
curl localhost:8787/healthz
```

Endpoints: `POST /v1/concepts:detect`, `GET /v1/config`, `GET /healthz`, `POST /v1/telemetry` (counters only, no PII). Requests are zod-validated, rate limited (60/min/IP), cached (LRU, 6 h TTL), CORS-locked to extension origins; Gemini failures always degrade to `{spec: null}`, never a 5xx.

Tests:

```sh
cd apps/backend && pnpm test
```

## Extension

```sh
cd apps/extension
pnpm install
pnpm build
```

Then open `chrome://extensions`, enable Developer mode, click "Load unpacked", and select `apps/extension/dist`. Open any educational YouTube video with captions and let it play; the widget materializes below the player when the concept is confidently detected. Dismissing a widget suppresses that widget type for the rest of the video.

Configuration knobs (confidence threshold, dwell, segment size) live in the backend env (`MIN_CONFIDENCE`, `DWELL_SECONDS`, `SEGMENT_SECONDS`, `CONSISTENCY_WINDOWS`) and are served to the extension via `/v1/config`.

## End-to-end verification

With the backend running and the extension built:

```sh
node tools/e2e/run.mjs
```

Drives real YouTube in Chromium with the unpacked extension: correct widget per video, dark and light theming, genuine slider/select/train interactions, SPA navigation without duplicates, and a clean console. Evidence lands in `testing-evidence/`.

## Troubleshooting

- No widget appears: check the video has captions; check `curl localhost:8787/healthz`; give it a segment or two — off-topic intros are correctly held back by the confidence gate.
- `mode: "mock"` in healthz: the backend didn't find `GEMINI_API_KEY` in its environment.
- Playback errors in the e2e harness: YouTube's bot heuristics occasionally refuse playback in automated sessions; the harness reloads and recovers automatically.
- Widget appears late on free-tier Gemini keys: flash-lite free quotas allow roughly 15 requests/minute; the extension budgets for this (background scanning yields to live detection and failures are never cached), so detection recovers within a segment once the minute window refills.
