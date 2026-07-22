# extension — YouTube Live Preview

A Manifest V3 Chrome extension that injects a **native-feeling, interactive
web-app preview** into the YouTube watch page. Built with Vite + React 19 +
[CRXJS](https://crxjs.dev) in the Fourthwall Turborepo.

While watching a programming/tutorial video, a polished preview panel appears in
the right rail (above related videos). It hosts a live, interactive demo that
runs entirely in-page — no new tab, instant, offline, and CSP-safe.

- **[docs/RESEARCH.md](./docs/RESEARCH.md)** — Sandpack vs. WebContainers vs.
  alternatives, and why the chosen runtime wins (Phase 1).
- **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** — full design: injection,
  messaging, lifecycle, performance, a11y, security (Phases 2–7).

## How it works (30-second version)

The preview runs inside a `chrome-extension://` iframe (a `web_accessible_resource`),
which is the only way to escape YouTube's page CSP. A dependency-free content
script (Shadow DOM, ~5 KB gz) mounts the panel and talks to the iframe over an
origin+nonce-checked `postMessage` protocol. React loads **lazily inside the
iframe only**. YouTube's SPA navigation is tracked via `yt-navigate-finish`.

## Structure

```
apps/extension/
├── manifest.config.ts     # MV3 manifest (YouTube scope, WAR sandbox, storage)
├── vite.config.ts         # Vite + React + CRXJS; sandbox.html as extra input
├── sandbox.html           # Extension-origin iframe document (the preview)
├── index.html             # Popup
├── public/icons/          # Toolbar icons
├── docs/                  # RESEARCH.md, ARCHITECTURE.md
└── src/
    ├── content/           # Injection: controller, panel, styles (plain DOM)
    ├── sandbox/           # React preview app (App, Preview, ErrorBoundary, bridge)
    ├── background/        # Service worker: settings + future AI seam
    ├── popup/             # Enable / collapse controls
    └── shared/            # protocol.ts, youtube.ts, settings.ts
```

## Develop

```bash
pnpm --filter extension dev
```

Load it in Chrome:

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select `apps/extension/dist`
4. Open any `https://www.youtube.com/watch?v=…` page — the panel appears in the
   right rail.

Vite hot-reloads the popup and iframe as you edit.

## Build

```bash
pnpm --filter extension build
```

Outputs an unpacked extension to `dist/` (zip it for the Chrome Web Store).

## Validation status

Verified in this repo: `pnpm build`, `pnpm check-types`, and `pnpm lint` are all
clean; the sandbox app renders with no console errors in light/dark and narrow/
wide layouts; and a handshake harness exercised the real bundle end-to-end
(6/6: ready, theme apply, video context, height-with-nonce, theme switch,
open-url relay). On-page behavior (SPA navigation, theater/fullscreen) is best
confirmed by loading the unpacked build in a real Chrome per the steps above.

## Customize

- **Where it injects / which pages** — `src/shared/youtube.ts`, `manifest.config.ts`.
- **The interactive demo** — `src/sandbox/Preview.tsx`.
- **Panel chrome (header, states)** — `src/content/panel.ts` + `styles.ts`.
- **Future AI / network work** — `src/background/index.ts`.
