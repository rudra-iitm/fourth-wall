# Phase 1 — Runtime research & decision

> Goal: inject a **live, interactive web-app preview** into the YouTube watch
> page that feels native, is **instant**, works **offline**, and survives
> YouTube's CSP. Sandpack was the suggested starting point; this document
> evaluates it objectively against alternatives and records the decision.

## TL;DR

**Chosen runtime: a prebuilt app rendered in a `chrome-extension://` iframe
(a `web_accessible_resource`).** It is the only option that is simultaneously
instant, offline, and CSP-clean when injected into youtube.com. Sandpack and
WebContainers were evaluated and rejected as the *default* path; Sandpack
remains viable as an **optional, lazily-loaded provider** for a future
"editable code" mode.

## Why the iframe origin matters (the constraint that drives everything)

Two facts, confirmed against Chrome's docs, shape the whole design:

1. **Content-script-injected iframes _are_ subject to the host page's CSP.**
   A plain `<iframe>` a content script injects into youtube.com is governed by
   YouTube's `frame-src`/CSP — which we cannot modify from a content script.
2. **A `chrome-extension://` iframe listed in `web_accessible_resources` is
   exempt from the host page's CSP** and runs under the *extension's own* CSP
   (`content_security_policy.extension_pages`, default `script-src 'self'`).

So the preview **must** live in an extension-origin iframe. That single
decision also gives us style isolation, `chrome.*` access inside the frame, and
a clean `postMessage` trust boundary (origin + source + nonce).

## Sandpack — findings

- **Architecture:** Sandpack does not run code in your page. It mounts a
  **bundler iframe hosted on a remote `*.codesandbox.io` origin**; your files
  are posted in over `postMessage`, transpiled/bundled/evaluated there. npm
  dependencies are fetched from CodeSandbox's CDN (`sandpack-cdn-v2.codesandbox.io`).
- **Bundle size:** `@codesandbox/sandpack-react` ≈ 70–90 KB gzip real-world
  (lazy CodeMirror/Lezer chunks on top of a ~13 KB core). `@codesandbox/sandpack-client`
  alone is ≈ 2.8 KB gzip — much lighter, but still needs the remote bundler.
- **Cold start:** dominated by **remote bundler boot + npm CDN fetch**, then
  transpile. A service worker caches transpilers for later loads. First paint is
  network-bound, not instant.
- **CSP:** needs remote origins allow-listed in `frame-src`/`connect-src`
  (`*.codesandbox.io`, the CDN) and the bundler uses eval/WASM internally. Inside
  MV3 you **cannot loosen `frame-src`/`connect-src` to arbitrary remote origins**
  the way a website can, and on youtube.com you're bound by YouTube's CSP.
- **Self-hosting:** possible (`sandpack-bundler` + `codesandbox-client`'s
  `build:sandpack`), but a fully local experience means self-hosting **both the
  bundler and a dependency CDN** — non-trivial and heavy to package in an
  extension.
- **Capabilities (strong):** React/Vue/Svelte/Solid/**Vite**/**Next**/vanilla
  templates, runtime file replacement (`updateSandbox`/`files`), npm + GitHub
  deps.
- **Security:** executes arbitrary user code isolated in a cross-origin iframe
  (good), but the default flow **sends code and fetches deps from third-party
  infrastructure** (privacy/availability/supply-chain coupling).

**Verdict:** excellent for an *editable playground of arbitrary projects*, but a
poor fit for an *offline, instant, injected demo*. Its hard network + remote-origin
dependency clashes with both MV3 and YouTube's page CSP.

## Alternatives — findings

- **StackBlitz WebContainers (`@webcontainer/api`):** requires **cross-origin
  isolation** (`COOP: same-origin` + `COEP: require-corp/credentialless`) and
  `SharedArrayBuffer`. youtube.com is not cross-origin isolated and a content
  script cannot make it so; only our own extension page could be isolated, and
  credentialless COEP is **Chromium-only** (breaks Firefox/Safari). It also
  **requires a commercial license for production** and boots a multi-MB Node
  runtime. **Rejected** for the injected default — worst CSP/licensing fit.
- **CodeSandbox Embed / define API:** loads a **remote** codesandbox.io frame →
  **not offline**, third-party origin/uptime dependency. Rejected.
- **esbuild-wasm / @swc/wasm-web (in-browser transpile):** ~9–10 MB WASM,
  transpiles but **doesn't resolve npm** (you supply the module graph), needs
  `'wasm-unsafe-eval'`. Useful only if we later want *live* transpile of
  user-edited code; overkill for a fixed demo.
- **Nodebox:** runs Node frameworks in-browser **without** cross-origin
  isolation (unlike WebContainers) but is heavier than plain transpile; a
  future option if server-framework demos are needed.
- **Prebuilt app in a `web_accessible_resources` iframe (CHOSEN):** fully local,
  instant, offline, runs under our own CSP, no remote origins, no license. The
  only trade-off is that the demo is **static** (rebuild + repackage to change
  it) and can't `npm install` arbitrary code at runtime — which our use case
  does not need.

## Comparison

| Option | Weight | Startup | Offline | CSP fit (extension→YouTube) | Browser support | Licensing | Maintenance |
|---|---|---|---|---|---|---|---|
| **Prebuilt app iframe (chosen)** | Light (our bundle, ~63 KB gz incl. React) | **Instant** | **Yes** | **Best** — WAR + own CSP | Broad | Ours | Rebuild to change demo |
| Sandpack client (self-host) | Medium + remote bundler | Network-bound | Only w/ self-host bundler+CDN | Poor as default; needs remote origins | Broad | MIT | Host bundler + CDN |
| Sandpack React | 70–90 KB gz + remote | Network-bound | No (default) | Poor | Broad | MIT | High |
| WebContainers | Heaviest (Node WASM) | ms after heavy load | Yes (post-load) | **Poor** — needs COI+SAB, Chromium-only | Chromium; FF/Safari partial | **Commercial for prod** | Vendor SDK |
| CodeSandbox embed | Light (remote) | Network-bound | **No** | Needs nested frame; 3rd-party | Broad | SaaS | Vendor |
| esbuild/SWC wasm | ~9–10 MB WASM | Fast | Yes | OK (`wasm-unsafe-eval`) | Broad | MIT | No npm resolve |

## Decision & extensibility

Ship the **prebuilt-app iframe** as the default runtime. The preview is exposed
behind an implicit provider boundary (the `sandbox.html` page + `postMessage`
protocol), so a future **"open in editor"** action can lazy-load a Sandpack
client (self-hosted bundler) *inside the same iframe* without touching the
injection layer. WebContainers stay off the table for the injected default for
the CSP/licensing reasons above.

_Sources: Chrome extension docs (content-scripts, web-accessible-resources,
content-security-policy), sandpack.codesandbox.io docs, webcontainers.io
(browser-support, enterprise/licensing), bundlephobia. Investigated Phase 1._
