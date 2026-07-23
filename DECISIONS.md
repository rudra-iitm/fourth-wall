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
