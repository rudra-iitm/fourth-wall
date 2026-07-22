# Artifact Specification v1.0

The **stable contract between any LLM and the extension's runtime.** A model (or
a build step) emits an *artifact*; the extension parses it, picks a runtime, and
renders it. The format is intentionally engine-agnostic: HTML is one `kind`, not
the whole spec. TypeScript source of truth: [`src/shared/artifact.ts`](../src/shared/artifact.ts).

## Design principles

1. **Format-agnostic.** An artifact declares a `kind`; a registry maps kind →
   engine. New engines drop in without changing the format.
2. **Reliable-by-default.** The primary kind is single-file **`html`** — the
   format current LLMs emit most reliably (see [AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md)).
3. **Streamable.** Files may be incomplete (`complete: false`) and appended to;
   patches express incremental edits. Supports token-by-token generation.
4. **Deterministic & self-contained.** A virtual file system + import map; no
   hidden state. Same artifact → same render.
5. **Secure by declaration.** The artifact states the capabilities it needs;
   the runtime grants nothing more. Defaults deny (no network, no storage).
6. **Future-proof.** `kind` is an open string; `capabilities` and `x` allow
   growth with no spec bump.

## Envelope

```jsonc
{
  "specVersion": "1.0",
  "id": "unique-stable-id",       // identity across updates/patches
  "version": 1,                    // monotonic; bumps on full replacement
  "createdAt": "2026-07-22T…",     // optional

  "metadata": {
    "title": "My App",
    "description": "…",            // optional
    "author": "claude|gemini|v0",  // optional — producing model/tool
    "source": "https://youtu.be/…",// optional — prompt/video origin
    "tags": ["chart", "demo"]      // optional
  },

  "kind": "html",                  // html | static | esm | component-tree | sandpack | webcontainer | <future>
  "runtime": "static-html",        // optional explicit engine override
  "runtimeRequirements": {          // optional
    "minSpecVersion": "1.0",
    "features": ["jsx"]
  },

  "entry": "index.html",           // entry path within files
  "files": {                        // virtual file system
    "index.html": { "content": "<!doctype html>…", "encoding": "utf-8", "complete": true }
  },
  "importMap": { "react": "/vendor/react.js" },   // optional bare-specifier → URL
  "dependencies": { "react": "19.0.0" },           // optional advisory (sandpack/wc)

  "assets": {                       // optional binary/large assets
    "logo.png": { "url": "data:image/png;base64,…" }
  },

  "env": { "PUBLIC_API_BASE": "…" },// optional PUBLIC values only — never secrets
  "preview": {                      // optional
    "background": "#0f0f0f",
    "initialRoute": "/",
    "viewport": "responsive",       // or { "width": 1024, "height": 640 }
    "autoHeight": true
  },

  "permissions": {                  // optional — defaults deny
    "network": "none",              // "none" | "same-origin" | ["https://api…"]
    "storage": false,
    "forms": false,
    "clipboard": "none",            // "none" | "write"
    "fullscreen": false
  },

  "capabilities": ["chart"],        // optional opt-in feature flags
  "x": { "tree": { … } }            // vendor bag; component-tree stores its root here
}
```

### Field reference

| Field | Req | Notes |
|---|---|---|
| `specVersion` | rec | Defaults to `"1.0"` if omitted. |
| `id`, `version` | rec | Identity + revision. Parser fills `id` if missing. |
| `metadata.title` | rec | Defaulted with a warning if missing. |
| `kind` | **yes** | Selects the runtime family. Unknown kinds are allowed (registry decides). |
| `entry` | cond | Required for file-based kinds; defaulted to `index.html` for html/static. |
| `files` | cond | Required unless `kind: "component-tree"`. Each value is a string (shorthand) or `{content, encoding?, contentType?, complete?}`. |
| `importMap` | no | Bare-specifier → URL (bundled or, if permitted, remote). |
| `permissions` | no | Least-privilege; unspecified fields default to deny. |
| `preview.autoHeight` | no | When true, the runtime reports content height so the panel fits it. |

## Kinds

| kind | Engine | Executes code? | Isolation | Use |
|---|---|---|---|---|
| `html` / `static` | StaticHtmlRuntime | yes | executor sandbox page → nested opaque iframe | **primary** — single/multi-file HTML |
| `component-tree` | ComponentTreeRuntime | **no** | none needed (safe registry) | lowest-privilege, deterministic UI |
| `esm` | Esm (planned) | yes | executor sandbox page, sucrase transpile | React/JSX offline |
| `sandpack` | Sandpack adapter (planned) | yes | executor + self-hosted bundler | npm-dependent projects |
| `webcontainer` | WebContainer adapter (planned) | yes | isolated extension page | full Node projects |

## Streaming & patches

A patch mutates a mounted artifact without a full remount — enabling streaming
generation, edits, and hot reload. Runtimes apply the ops they understand.

```jsonc
{ "op": "put-file",      "path": "index.html", "file": { "content": "…" } }
{ "op": "append-file",   "path": "index.html", "chunk": "…more…", "complete": false }
{ "op": "delete-file",   "path": "old.js" }
{ "op": "set-entry",     "entry": "main.html" }
{ "op": "merge-metadata","metadata": { "title": "…" } }
{ "op": "patch-import-map","importMap": { "react": "…" } }
{ "op": "tree",          "tree": { … } }   // component-tree: new UI root
{ "op": "commit" }                          // finalize a streamed generation
```

**Parse-safe guard:** runtimes only *execute* a file once it's `complete` (or a
`commit` arrives). This is v0's "LLM Suspense" idea — users never see a
half-streamed document run.

## Component tree (the code-free kind)

`kind: "component-tree"` stores a serializable UI root at `x.tree`:

```jsonc
{ "type": "stack", "props": { "gap": 12 }, "children": [
  { "type": "heading", "children": ["Title"] },
  { "type": "button", "props": { "href": "https://…" }, "children": ["Open"] }
]}
```

`type` must resolve to a component in the audited registry
([`componentTree.tsx`](../src/runtime/runtimes/componentTree.tsx)); unknown types
render nothing (fail-safe). No arbitrary code executes.

## Versioning

- **Spec** version is `specVersion`. Additive changes keep `1.x`; breaking
  changes bump the major and `runtimeRequirements.minSpecVersion` gates old
  runtimes out gracefully.
- **Artifact** revisions use `version` (full replace) and patches (incremental).

## Producing an artifact from an LLM (prompt sketch)

> "Return ONLY a JSON artifact matching spec v1.0. Prefer `kind:"html"` with a
> single self-contained `index.html` (inline CSS+JS, no external requests).
> Declare `permissions` you need; default to none."

Because HTML is the highest-reliability target, the default prompt biases models
toward it; richer kinds are opt-in.
