export const panelStyles = /* css */ `
:host {
  --fw-radius: 12px;
  --fw-font: "Roboto", "Segoe UI", system-ui, -apple-system, sans-serif;
  --fw-ease: cubic-bezier(0.2, 0, 0, 1);
}

.card {
  /* light theme */
  --bg: #ffffff;
  --bg-elevated: #f9f9f9;
  --border: rgba(0, 0, 0, 0.1);
  --text: #0f0f0f;
  --text-dim: #606060;
  --accent: #065fd4;
  --skeleton: rgba(0, 0, 0, 0.06);
  --skeleton-shine: rgba(0, 0, 0, 0.03);
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.06);

  font-family: var(--fw-font);
  color: var(--text);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--fw-radius);
  box-shadow: var(--shadow);
  overflow: hidden;
  margin: 0 0 16px 0;
  box-sizing: border-box;
  contain: layout paint style;
  animation: fw-in 260ms var(--fw-ease) both;
}

.card[data-theme="dark"] {
  --bg: #0f0f0f;
  --bg-elevated: #1f1f1f;
  --border: rgba(255, 255, 255, 0.14);
  --text: #f1f1f1;
  --text-dim: #aaaaaa;
  --accent: #3ea6ff;
  --skeleton: rgba(255, 255, 255, 0.08);
  --skeleton-shine: rgba(255, 255, 255, 0.04);
  --shadow: none;
}

@keyframes fw-in {
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .card { animation: none; }
  * { transition: none !important; }
}

/* ------------------------------------------------------------------ header */
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}

.brand { display: flex; align-items: center; gap: 10px; min-width: 0; }

.dot {
  width: 10px; height: 10px; border-radius: 50%;
  background: linear-gradient(135deg, #4f46e5, #3ea6ff);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent);
  flex: none;
}

.titles { display: flex; flex-direction: column; min-width: 0; }
.title { font-size: 13px; font-weight: 600; line-height: 1.2; letter-spacing: 0.1px; }
.subtitle {
  font-size: 11px; color: var(--text-dim); line-height: 1.3;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}

.actions { display: flex; align-items: center; gap: 2px; flex: none; }

.icon-btn {
  display: inline-grid; place-items: center;
  width: 30px; height: 30px; padding: 0; margin: 0;
  border: none; border-radius: 50%;
  background: transparent; color: var(--text-dim);
  cursor: pointer;
  transition: background 140ms var(--fw-ease), color 140ms var(--fw-ease);
}
.icon-btn:hover { background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
.icon-btn:active { transform: scale(0.94); }
.icon-btn:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* -------------------------------------------------------------------- body */
.body {
  --frame-h: 420px;
  position: relative;
  height: var(--frame-h);
  transition: height 240ms var(--fw-ease);
  background: var(--bg);
}

.card[data-collapsed="true"] .body { height: 0; }
.card[data-collapsed="true"] .header { border-bottom-color: transparent; }

.frame {
  position: absolute; inset: 0;
  width: 100%; height: 100%;
  border: 0; display: block;
  background: var(--bg);
  color-scheme: normal;
}

/* --------------------------------------------------------- status overlays */
.status {
  position: absolute; inset: 0;
  background: var(--bg);
  transition: opacity 220ms var(--fw-ease), visibility 220ms;
}
.status.hidden { opacity: 0; visibility: hidden; pointer-events: none; }

.skeleton { padding: 18px; display: flex; flex-direction: column; gap: 12px; }
.sk-line, .sk-block, .sk-pill {
  position: relative; overflow: hidden;
  background: var(--skeleton); border-radius: 6px;
}
.sk-line { height: 12px; }
.sk-line.w60 { width: 60%; }
.sk-line.w90 { width: 90%; }
.sk-block { height: 46%; min-height: 120px; border-radius: 10px; margin: 4px 0; }
.sk-row { display: flex; gap: 10px; }
.sk-pill { height: 30px; flex: 1; border-radius: 999px; }

.sk-line::after, .sk-block::after, .sk-pill::after {
  content: ""; position: absolute; inset: 0;
  transform: translateX(-100%);
  background: linear-gradient(90deg, transparent, var(--skeleton-shine), transparent);
  animation: fw-shimmer 1.4s infinite;
}
@keyframes fw-shimmer { 100% { transform: translateX(100%); } }

/* ------------------------------------------------------------------- error */
.error {
  position: absolute; inset: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 12px; padding: 24px; text-align: center;
}
.error-icon { color: #f0a020; }
.error-msg { margin: 0; font-size: 13px; color: var(--text-dim); max-width: 34ch; line-height: 1.5; }
.retry {
  font-family: inherit; font-size: 13px; font-weight: 600;
  color: #fff; background: var(--accent);
  border: none; border-radius: 999px;
  padding: 8px 18px; cursor: pointer;
  transition: filter 140ms var(--fw-ease), transform 140ms var(--fw-ease);
}
.retry:hover { filter: brightness(1.08); }
.retry:active { transform: scale(0.97); }
.retry:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
`;
