# AI-First Architecture — research & decisions

This extension is a **runtime for LLM-generated interactive applications**, not a
viewer for one hard-coded app. This document records the research that shaped it
and the pluggable architecture that resulted.

Companion docs: [ARTIFACT_SPEC.md](./ARTIFACT_SPEC.md) (the LLM↔extension
contract), [RESEARCH.md](./RESEARCH.md) (Sandpack/WebContainer runtime study),
[ARCHITECTURE.md](./ARCHITECTURE.md) (YouTube injection layer).

## 1. What format should an LLM emit? (evidence, not assumption)

We evaluated 10 candidate formats. The MV3 constraint disqualifies anything
needing Node/a dev server/npm-at-runtime, and LLM reliability varies enormously
by format.

| Format | LLM reliability | Determinism | MV3 fit | Streaming | Patching |
|---|---|---|---|---|---|
| **Single-file HTML** | **Highest** | High | Excellent | Excellent | Whole-file |
| Multi-file HTML/CSS/JS | High | High | Good | Good | Per-file |
| React multi-file (JSX) | High | Med (transpile) | OK (`wasm-unsafe-eval`/sandbox) | Good | Per-file |
| Sandpack `files` map | High | Med | Good | Good | Per-file |
| Component tree (no eval) | Low–Med | **Highest** | **Perfect** | Excellent | Node-level |
| Vite / WebContainer / WASM / prebuilt | Low–Med | Low–High | Poor–OK | mixed | mixed |

**Evidence:** Claude Artifacts leads with **single-page HTML** + single-component
React; v0 emits Next.js (needs a build pipeline); Bolt emits full WebContainer
projects (needs cross-origin isolation). Single-file HTML is repeatedly cited as
the most reliable, self-contained LLM app target.

**Decision — three tiers:**
- **Primary: `html`** (single/multi-file). Highest reliability, trivially
  streamable, renders by dropping a string into a sandboxed iframe.
- **Secondary: `esm`/`sandpack`** (React via in-sandbox transpile) for stateful
  apps — planned engine.
- **Safety tier: `component-tree`** (JSON, no code execution) — maximally
  deterministic and secure; lowest LLM familiarity, so secondary.

## 2. How do the leading products render & isolate? (patterns adopted)

Documented/reverse-engineered study of Claude Artifacts, ChatGPT/Gemini Canvas,
v0, Bolt, Lovable, Replit, StackBlitz, CodeSandbox. The reusable patterns:

1. **Untrusted code → sandboxed, separate/opaque-origin iframe.** Near-universal
   (Claude renders on `claudeusercontent.com`; CodeSandbox on a different
   subdomain "to prevent tampering with host cookies"). → We run generated code
   in a **manifest sandbox page** (opaque origin) + a **further-nested
   `allow-scripts` iframe**.
2. **`postMessage` is the only bridge,** with strict origin + shape validation;
   the parent context is never shared. → Our host↔executor↔frame protocol.
3. **Client-side eval for single-file UI; cloud VMs only for full-stack.** We
   need no backend for the primary tiers.
4. **Stream behind a "suspense" guard, not raw tokens** (v0's LLM Suspense) so
   users never see broken intermediate states. → Our executor only runs a file
   once `complete`/`commit`.
5. **Hot reload via re-eval, not reload** to preserve state and feel instant. →
   `applyPatch` hot-swaps in place.
6. **Cache compiled output / deps (IndexedDB); transpile off-main-thread.** →
   Planned for the `esm` engine (see §3).

## 3. Prebuilt vs. runtime compilation (support both)

| | Prebuilt static | Runtime compile |
|---|---|---|
| Startup | **Instant** | Pay transform each open (esbuild-wasm ~8–11 MB) |
| Offline | Trivial | Only if compiler+deps bundled |
| Incremental edits | Weak | **Strong** |
| MV3 CSP | Cleanest (`script-src 'self'`) | Needs `wasm-unsafe-eval` or a sandbox page |

**Decision:** static fast-path is the default; a runtime-transpile path is the
opt-in for freshly generated/edited React. Recommended runtime stack (planned
`esm` engine): **sucrase** (eval-free JSX→JS) → blob-module ESM + import map →
**locally bundled React**, all inside the executor sandbox page. No npm at
runtime, no remote code, fully offline. (esbuild-wasm is the heavier alternative
when real bundling/dependency resolution is required.)

**Critical CSP finding:** a `sandbox="allow-scripts" srcdoc` iframe inside an MV3
extension page **inherits the strict `extension_pages` CSP** (inline scripts
blocked). The only reliable opaque-origin path is a **manifest `sandbox.pages`
page** with its own permissive CSP. This is why `executor.html` exists.

## 4. The pluggable runtime (implemented)

```
 host/artifact (raw)                      Trusted host  (sandbox.html, ext origin)
        │                                 ┌───────────────────────────────────────┐
        ▼                                 │  Artifact Parser   (validate+normalize)│
  RuntimeHost ───────────────────────────│  Runtime Registry  (select by kind)    │
        │  selected engine                │                                        │
        ├───────────────► ComponentTreeRuntime  ── renders in host (no code exec)  │
        │                                 └───────────────────────────────────────┘
        └───────────────► StaticHtmlRuntime ──postMessage──► executor.html
                          (+ esm/sandpack/webcontainer         (sandbox page, opaque)
                            adapters, gated off)                   └─ nested allow-scripts
                                                                       iframe (untrusted app)
```

**Contracts** (`src/runtime/types.ts`): a `Runtime` (`isAvailable`, `canRender`,
`mount`) returns a `RuntimeHandle` (`update`, `applyPatch`, `setTheme`,
`dispose`). Everything downstream of the parser depends only on these interfaces
— **the only file that names concrete engines is `src/runtime/index.ts`.**

**Selection** (`registry.ts`): explicit `artifact.runtime` → available engine
matching `kind` → matching-but-unavailable (host shows "engine not enabled").
Adding an engine = implement `Runtime` + register. Nothing else changes.

**Isolation model:**
- `component-tree` runs in the trusted host but executes **no code** (audited
  registry; unknown nodes render nothing).
- `html`/`esm` run in the **executor** — a manifest sandbox page (opaque origin,
  no `chrome.*`) — inside a **further-nested `allow-scripts` iframe** (its own
  opaque origin), so untrusted code can reach neither the executor's relay logic,
  the host, nor any extension API. Defense-in-depth, mirroring Claude/CodeSandbox.
- Trust boundary on every message: origin + source + per-panel nonce.
- Capabilities are least-privilege and declared per artifact.

**Streaming / hot reload:** `host/artifact-patch` → `RuntimeHandle.applyPatch`.
The executor accumulates `append-file` chunks and only renders on
`complete`/`commit` (the suspense guard); component-tree reconciles node patches.

## 5. Why this stays viable for years

- **The format is the interface.** As models improve, better output slots into
  the same envelope; the extension doesn't change.
- **Engines are swappable.** Today: StaticHtml + ComponentTree. Tomorrow: enable
  the ESM/Sandpack/WebContainer adapters (already registered) or add a new one —
  behind the same `Runtime` interface.
- **Isolation is engine-independent.** The executor sandbox page hosts whatever
  runs untrusted code; security doesn't regress when a new engine lands.
- **Streaming/patching are first-class,** matching where model UX is heading
  (partial output, incremental edits, long-running apps).
- **The background worker is the AI seam.** `artifact/get` returns a demo today;
  it's the exact call site where an LLM API (Gemini/OpenAI/Claude) plugs in and
  streams artifacts/patches through the existing protocol — no downstream change.

## 6. What's implemented vs. planned

**Implemented & validated** (build + types + lint clean; 7/7 end-to-end pipeline
test against the real bundles — both runtimes mount, hot-patch without remount,
executor isolation chain reports height, open-url relays, theme propagates):
- Artifact spec + parser, runtime registry/selector, `RuntimeHost`.
- **StaticHtmlRuntime** (primary) via the executor sandbox page + nested iframe.
- **ComponentTreeRuntime** (code-free tier).
- Streaming/patch protocol; two built-in demo artifacts (one per runtime),
  switchable from the popup.

**Planned (registered, gated off):** ESM/sucrase engine, Sandpack adapter,
WebContainer adapter, IndexedDB output cache, and the live LLM source in the
worker. Each is a drop-in behind the `Runtime` interface / the `artifact/get`
seam.

**Verification note:** the executor's opaque-origin CSP behavior is only enforced
under a real `chrome-extension://` load; the pipeline test exercised the full
message/render chain over http (where the plumbing is identical). Load the
unpacked build in Chrome to confirm the sandbox-page CSP in situ.
