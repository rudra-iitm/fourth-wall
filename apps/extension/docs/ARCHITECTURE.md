# Architecture

A Manifest V3 Chrome extension that injects a native-feeling **interactive
preview** into the YouTube watch page. Built with Vite + React 19 + CRXJS in the
Fourthwall Turborepo.

**This document covers the YouTube injection layer.** The preview surface it
injects is a **pluggable runtime for AI-generated apps** — see
[`AI_ARCHITECTURE.md`](./AI_ARCHITECTURE.md) and [`ARTIFACT_SPEC.md`](./ARTIFACT_SPEC.md).
See [`RESEARCH.md`](./RESEARCH.md) for the runtime evaluation that led here.

> Note: the trusted iframe (`sandbox.html`) no longer renders a single fixed
> `<Preview/>`; it hosts `RuntimeHost`, which parses an artifact and mounts the
> selected engine. Untrusted generated code runs in a second, opaque-origin
> `executor.html` sandbox page. The injection mechanics below are unchanged.

## The three contexts

```
┌──────────────────────── youtube.com (host page) ────────────────────────┐
│                                                                          │
│   Content script  (isolated world, NO framework — plain DOM, ~5 KB gz)   │
│   ├─ InjectionController  … SPA lifecycle, observers, cleanup            │
│   └─ PreviewPanel         … Shadow-DOM card + lazy iframe                 │
│         │  window.postMessage  (origin + source + nonce checked)         │
│         ▼                                                                 │
│   ┌── chrome-extension://<id>/sandbox.html  (extension origin) ───────┐   │
│   │   React app: App → ErrorBoundary → <Preview/> (lazy chunk)        │   │
│   │   Escapes YouTube CSP · own CSP · offline · instant               │   │
│   └───────────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────────────┘
        ▲  chrome.runtime messaging
        │
   Background service worker  … settings, seam for future AI/network work
        ▲
   Popup (action)  … enable / collapse toggles (chrome.storage.sync)
```

Source layout:

| Path | Role |
|---|---|
| `src/content/index.ts` | Tiny bootstrap; guards double-injection & sub-frames |
| `src/content/controller.ts` | Lifecycle: SPA nav, mount/teardown, observers |
| `src/content/panel.ts` | Shadow-DOM panel + iframe host + message handling |
| `src/content/styles.ts` | Panel CSS (string, injected into shadow root) |
| `src/sandbox/*` | Trusted host app: `RuntimeHost` + registry (runs in the extension iframe) |
| `src/executor/*` | Untrusted sandbox-page code that runs generated artifacts |
| `src/runtime/*` | Pluggable runtime abstraction + engines (see AI_ARCHITECTURE.md) |
| `src/background/index.ts` | Settings + `artifact/get` (the AI seam) |
| `src/popup/*` | Control panel (enable / collapse / runtime switcher) |
| `src/shared/*` | `artifact.ts` (spec), `protocol.ts`, `youtube.ts`, `settings.ts`, `demos.ts` |

## Key decisions

### Why a Shadow-DOM host + an extension-origin iframe
- **Shadow DOM** fully isolates the panel's chrome (header/skeleton/error) from
  YouTube's global CSS — nothing leaks in or out.
- The heavy content runs in a **`web_accessible_resources` iframe**. Per Chrome's
  docs, a content-script-injected *plain* iframe is bound by YouTube's CSP, but
  an **extension-origin** iframe is exempt and runs under our own CSP. This is
  what makes the preview possible at all. (See RESEARCH.md.)

### Why no framework in the content script
The content script is plain TypeScript/DOM (~5 KB gz, zero React). It runs on
*every* YouTube page, so its execution cost must be near-zero. React only loads
**inside the iframe, lazily**, once the panel scrolls near the viewport.

### Messaging protocol (`src/shared/protocol.ts`)
A single typed union covers all three seams so the compiler catches drift.
Handshake and trust model:

1. Iframe loads → sandbox posts `sandbox/ready` (no secret, `targetOrigin: *`).
2. Host validates `event.origin === chrome-extension://<id>` **and**
   `event.source === iframe.contentWindow`, then replies `host/init` with a
   per-panel **nonce**, theme, and video context.
3. Sandbox locks onto the parent origin from that message; every later message
   (both directions) echoes the nonce and targets the locked origin, so the
   secret never leaks to an unexpected parent.

This is validated end-to-end against the real bundle (6/6 assertions: ready,
theme apply, video render, height-with-nonce, theme switch, open-url relay).

### SPA navigation (Phase 3)
YouTube is a Polymer SPA; full page loads are rare. The controller listens to
**`yt-navigate-finish`** and **`yt-page-data-updated`** on `document` (plus an
initial synchronous sync), coalescing bursts into one `requestAnimationFrame`.
On each sync it mounts on `/watch?v=…` and tears down elsewhere.

### Injection target & layout adaptation
The panel mounts as the **first child of `#secondary-inner`** (the right rail,
above related videos). This one position adapts to every layout for free:
- **Default two-column:** sits to the right of the player.
- **Narrow / one-column:** YouTube reflows the rail below the video; the panel
  flows with it. The preview's own **CSS container query** switches to a wider
  two-column layout when the rail is wide.
- **Theater:** rail moves below the theater player; panel stays visible.
- **Fullscreen / miniplayer:** an attribute `MutationObserver` on
  `<ytd-watch-flexy>` (`fullscreen`, `miniplayer-is-active`) + `fullscreenchange`
  hides the panel (`display:none`) rather than destroying it — no re-init cost.

### Across video → video navigation
The panel is **created once and reused**. On navigation to a new video the
controller updates the video context in place (no remount) → no flicker, no
re-init. It only rebuilds if YouTube replaced the rail element (the mount
`MutationObserver` re-detects it).

### Theme (dark/light)
An attribute `MutationObserver` on `<html dark>` mirrors YouTube's theme into the
panel (`data-theme`) and posts `host/theme` into the iframe, which flips CSS
variables instantly. `prefers-color-scheme` covers the popup.

## Performance engineering (Phase 5)

- **Content script:** no framework; a single mount `MutationObserver` that
  **disconnects the moment it succeeds**; attribute observers use tight
  `attributeFilter`s; SPA syncs are rAF-coalesced.
- **Lazy iframe:** an `IntersectionObserver` (`rootMargin: 600px`) sets the
  iframe `src` only when the panel nears the viewport, then disconnects.
- **Code splitting:** the interactive `Preview` is a dynamic `import()` behind
  `Suspense`; the app shell + handshake ship first.
- **Content-fit height:** the iframe reports its natural height (rAF-batched
  `ResizeObserver`, dedup'd) and the host clamps it `[260, 640]` — no layout
  thrash, no scrollbars in range.
- **Cleanup / no leaks:** every observer and listener has a disposer;
  `destroy()` blanks the iframe `src`, disconnects observers, removes nodes;
  `pagehide` disposes the controller.
- **Idempotency:** `#fw-yt-preview-host` presence check + a `window` flag guard
  against duplicate injection (HMR, racing observers, sub-frames).

## Error handling & recovery (Phase 4)
- **Load watchdog:** if the iframe doesn't signal `ready` within 8 s, the host
  shows a native error card with a Reload button.
- **React `ErrorBoundary`:** catches render/runtime crashes, reports them to the
  host (`sandbox/error`), attempts **one automatic remount**, then offers manual
  retry — no full reload needed.
- **Reload:** blanks to `about:blank` then reloads, rebooting the React tree.

## Accessibility & polish (Phase 7)
- Semantic roles: `role="status"`/`aria-live` skeleton, `role="alert"` errors,
  `role="switch"` toggles, labelled range inputs and icon buttons.
- Visible `:focus-visible` rings throughout; keyboard-operable everywhere.
- `prefers-reduced-motion` disables mount/transition animations.
- Mounting animation, shimmer skeleton, spring-like control transitions.

## Security
- Trust boundary on every message: origin + source + nonce.
- Iframe `sandbox="allow-scripts allow-same-origin"`, `referrerpolicy=no-referrer`.
- Minimal permissions: **`storage`** only; host match limited to
  `*://www.youtube.com/*`; `web_accessible_resources` limited to that match.
- `sandbox/open-url` is validated (http/https only) and opened with
  `noopener,noreferrer`.

## Future AI features (the seam)
The **background service worker** is the single place privileged/cross-origin
work will live (content scripts are bound by YouTube's CSP/CORS; the worker is
not). "Generate a demo for this video" would: content → `chrome.runtime` →
worker fetches/streams from an API → results piped into the sandbox over the
existing `host/*` protocol. No injection-layer changes required.

## Known limitations / next steps
- The panel shows on **all** watch pages. A classifier (title/category, or an AI
  gate) could restrict it to programming/tutorial videos.
- Fullscreen hides the panel (the rail is unavailable there) — expected.
- Live-editable code is not built; it's a documented lazy Sandpack provider.
- Verified via build, type-check, lint, standalone render, and an E2E handshake
  harness. Final on-page verification requires loading the unpacked build in a
  real Chrome (`chrome://extensions`) — steps in the README.
