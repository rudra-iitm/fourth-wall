# extension

A Manifest V3 Chrome extension built with [Vite](https://vite.dev), React 19, and
[CRXJS](https://crxjs.dev). Part of the Fourthwall Turborepo.

## Structure

```
apps/extension/
├── manifest.config.ts   # MV3 manifest (permissions, scripts, icons)
├── vite.config.ts       # Vite + React + CRXJS
├── index.html           # Popup entry
├── public/icons/        # Toolbar / store icons
└── src/
    ├── popup/           # React popup UI (action.default_popup)
    ├── background/      # Service worker
    └── content/         # Content script injected into pages
```

## Develop

From the repo root:

```bash
pnpm --filter extension dev
```

Or from this directory: `pnpm dev`. Vite serves the extension with hot-reload and
writes an unpacked build to `dist/`.

Load it in Chrome:

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right)
3. Click **Load unpacked** and select `apps/extension/dist`

The popup, content script, and background worker reload automatically as you edit.

## Build

```bash
pnpm --filter extension build
```

Produces a production bundle in `dist/`, ready to load unpacked or zip for the
Chrome Web Store.

## Customize

- **Permissions / matched pages** — edit `manifest.config.ts`.
- **Popup UI** — edit `src/popup/`.
- **Page logic** — edit `src/content/`.
- **Background events** — edit `src/background/`.
