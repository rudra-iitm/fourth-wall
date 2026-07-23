# Decisions

## Phase 0 — Repository Audit (2026-07-23)

### Inventory

- Turborepo monorepo, pnpm 9, Node 24, TypeScript 5.9, Prettier, ESLint 9 flat config.
- `apps/extension`: MV3 Chrome extension built with Vite 7 + @crxjs/vite-plugin 2. Contains:
  - Content script with a working SPA-navigation controller (`yt-navigate-finish` handling, theme observer on `<html dark>`, immersive/theater observers, mount retry via MutationObserver) — injects a "PreviewPanel" into `#secondary-inner` (the sidebar), hosting a sandboxed extension iframe that renders demo artifacts (static HTML or a JSON component tree) via a postMessage bridge and an eval executor page.
  - React 19 popup with settings; service worker serving settings + demo artifacts from `chrome.storage`.
  - Docs folder with earlier research notes (`docs/ARCHITECTURE.md`, `AI_ARCHITECTURE.md`, `RESEARCH.md`, `ARTIFACT_SPEC.md`).
- `packages/ui`: three stub React components, used only by the popup.
- `packages/eslint-config`, `packages/typescript-config`: standard shared config, healthy.
- No backend, no tests, no CI, no transcript logic, no Gemini integration.
- Committed `dist/` output exists in git history under `apps/extension/dist` (ignored going forward by `apps/extension/.gitignore`).

### Git state

- Branch `main`, remote `origin` → github.com/rudra-iitm/fourth-wall.
- All 5 existing commits authored by `Rudra Pratap Singh <rudransh.iitm@gmail.com>`; repo and global git identity are the same. All commits in this session use that identity, no attribution trailers.

### Keep / refactor / delete

- Keep: monorepo layout, Vite + CRXJS toolchain, manifest config pattern, icons, `shared/youtube.ts` SPA helpers (extended), settings storage pattern, Shadow DOM styling approach.
- Refactor: content controller re-targeted from sidebar `#secondary-inner` to below-player `#below`; panel rewritten as a native-looking widget surface rendering widgets directly in the Shadow DOM instead of a sandboxed iframe.
- Delete: sandbox/executor iframe runtime, artifact spec + parser + demos, React popup and React dependency, `packages/ui`, stale docs under `apps/extension/docs`. Rationale: the mission requires first-party in-page widgets driven by a backend, not an artifact-rendering sandbox; the iframe hop adds latency, breaks the native feel, and the eval-based executor conflicts with a lean, reviewable MV3 surface.
- Stray code comments exist in `content/controller.ts`, `content/panel.ts`, and sandbox files; all are removed or deleted with their files (zero-comment policy).

### Baseline decisions

- Gemini API key verified live (curl → 200). Available models include `gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-3.6-flash`. Structured output via `responseMimeType: application/json` + `responseSchema` verified working, ~1.0 s round trip on `gemini-3.5-flash-lite`.
- Classification model: `gemini-3.5-flash-lite` (fast-class, cheapest, ~1 s structured response fits the 2.5 s materialization budget). Configurable via `GEMINI_MODEL` env var.
- Key lives in `apps/backend/.env` (gitignored); `.env.example` ships without it. A deterministic mock mode (`GEMINI_MOCK=1`) keeps tests hermetic.
- Backend: Node + TypeScript + Fastify in `apps/backend` (rationale in ARCHITECTURE.md).

## Phase 1 — Architecture

- Single Gemini call merges detection + widget-spec generation: the spec payload is ~40 tokens, so a second generate call would add ~1 s latency for nothing. `/v1/widgets:generate` is therefore folded into `/v1/concepts:detect`.
- Widgets render directly in the content script's Shadow DOM, not a sandboxed iframe: removes an iframe handshake + postMessage hop from the latency path, inherits YouTube theme tokens for free, and the widgets are first-party trusted code (no arbitrary generated code to sandbox).
- Transcript source: caption tracks from the player response, fetched as `fmt=json3` by the content script with page credentials. Main-world bridge only reads the track list.
- Segment size 15 s with a 45 s look-back window: fine enough to catch topic changes, coarse enough for effective caching.
- `thinkingBudget: 0` on flash-lite classification calls: measured structured output ~1.0 s; thinking adds latency without accuracy gain at this task size.

## Phase 6 — Browser verification

- YouTube's timedtext endpoint now returns empty bodies without a `pot` (proof-of-origin) token, and `get_transcript` returns `FAILED_PRECONDITION` even for YouTube's own transcript panel in this environment. Transcript acquisition therefore uses the InnerTube `/youtubei/v1/player` endpoint with an `ANDROID` client context from the content script (same-origin), whose caption URLs are not POT-gated. Verified: 340-cue transcript fetched for the pendulum test video.
- The InnerTube call is made from the content script, not the service worker: the same request from the extension service worker is rejected with 403 (extension origin), while page-origin requests succeed.
- The main-world bridge and the `scripting` permission were removed entirely once transcript acquisition stopped needing page globals; the extension now requests zero API permissions beyond host permissions for youtube.com and the local backend.
- Playwright's default `--enable-automation` flag makes YouTube's player fail with "Something went wrong"; the e2e harness strips it. Playback still fails intermittently on some very popular videos (bot heuristics); the harness recovers by reloading, and the neural-net scenario uses StatQuest's gradient-descent lecture instead of 3Blue1Brown, which tripped the check repeatedly.
- SPA navigation is exercised through the real user flow (search box → results → watch) because YouTube's lockup sidebar cards navigate from internal data, ignoring modified hrefs. The search hop full-loads in a fresh automated profile; the results→watch hop is verified SPA (window marker survives), with exactly one injected host after navigation.
- Measured: widget materializes ~5.1 s after playback start on cold caches (includes off-topic intro segments correctly held back by the 0.7 confidence gate); cached segments re-materialize in <20 ms; backend Gemini round trip ~1.0–1.6 s, within the 2.5 s concept-boundary budget.

## Phase 7 — Hardening

- `packages/eslint-config` and `packages/typescript-config` keep their react/next presets even though only `base` is consumed now: they are inert shared-config templates, and deleting them buys nothing.
- Playwright is a root devDependency used only by `tools/e2e`; it is not part of any runtime bundle.

## UI overhaul — Interactive Lab framework

- The lab UI kit is vanilla TS component factories, not React: the content script is deliberately dependency-free (61 kB bundle, no framework runtime inside YouTube's page), and the kit delivers the same composability the redesign brief asked React for. Documented trade-off: no vDOM, so components expose imperative `setValue`/`set`/`tick` handles.
- Design research done with the ui-ux-pro-max design database: glassmorphism spec (blur 10–20 px, translucent 10–30 % fills, 1 px light borders), ease-out entrances / ease-in exits, 150–300 ms micro-interactions, animated values over jumps, 44 px touch targets, reduced-motion support. Direction chosen: YouTube-native chrome + Gemini gradient accents + glass HUD, rejecting the database's academic/cyberpunk suggestions as off-brand for a native-feeling YouTube surface.
- Simulation-as-hero layout: metrics float over the canvas as HUD chips and the action toolbar floats at the bottom of the stage, so the stage owns the card; parameters live in cards below; advanced telemetry (7 physics metrics + energy split bar) sits behind a collapsible to keep first-glance density low.

## Timeline dynamics and concept library expansion

- Six new widget types (pulley, projectile, waves, spring, sorting, derivative) join the original three; each is one lab-framework module plus one backend schema entry, validating the plugin architecture.
- Dwell default lowered 20 s → 12 s: with 15 s segments and 2-window consistency, a topic change now swaps the lab ~15–30 s after the speaker moves on, which matches how tutors actually transition; flicker protection is unchanged.
- Seeks bypass hysteresis entirely: an explicit jump is an unambiguous statement of intent, so the widget for the target timestamp materializes immediately from cache.
- Background timeline scan pre-detects up to 120 segments per video at one request per 2.5 s — inside the 60/min rate limit alongside live detection, and both caches make repeat visits free. Cap documented as a gap for videos longer than ~30 min, where scanning covers the first 30 and prewarm handles the rest.
- Scheduler behavior is locked in by extension unit tests (vitest + happy-dom, faked timers) rather than by hunting for real videos that switch topics on cue.

## Gemini quota budget

- Empirically measured this key's flash-lite limit: ~17 requests/minute before sustained 429s. The first timeline-scan design (one scan every 2.5 s plus per-segment prewarm plus live detections) tripped it, and 429s during two E2E scenarios starved the following ones.
- Two-layer fix: classifier failures are transient — never cached at the backend (`cache-control: no-store`) and held only 15 s at the worker, so recovery is immediate once quota refills; and the request budget was redesigned around ~15 RPM: the separate prewarm is gone (the scan supersedes it), the scan runs every 8 s with a 12 s warmup, always picks the nearest unscanned segment ahead of the playhead, and yields whenever a live detection ran in the last 3 s. Live playback needs ~4 detections/min, leaving the scan ~7/min — comfortably inside the measured limit with headroom for seeks.
- The e2e harness cools down 30 s between scenarios for the same reason: five videos back-to-back share one key's rolling minute window.

## Stale service-worker root cause

- The persistent e2e Chrome profile cached the extension's compiled service worker from before the widget-library expansion. That old worker's `isWidgetSpec` validator only knew pendulum/flexbox/neuralnet, so it silently discarded every pulley/projectile spec as invalid — while content scripts (loaded fresh from disk each injection) ran new code. Symptom: detections returned `spec: null` only in the e2e profile; identical requests from fresh profiles and from a direct in-worker fetch returned valid specs.
- Fix: the harness deletes the browser profile before every run, so Chrome installs the extension (and registers its service worker) fresh. Real users are unaffected — Chrome re-registers the worker when an unpacked extension is reloaded or a store extension updates — but this is documented as a hazard for anyone iterating on the extension with a long-lived test profile.

## Taxonomy sharpening side effect

- After the 9-widget taxonomy landed, StatQuest's "Gradient Descent, Step-by-Step" (about linear-regression fitting) dropped from neuralnet 0.85 to 0.3–0.5: with derivative and other concepts available, Gemini correctly stops treating every mention of gradient descent as neural-network content, and the confidence gate keeps the surface empty. This is the gate working as designed. The e2e neural-net scenario now uses IBM's "Neural Networks Explained in 5 minutes" (weights, hidden layers, activations — detects 0.8–0.95 from the first segment).
