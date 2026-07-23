export const surfaceStyles = `
:host {
  all: initial;
  display: block;
  contain: content;
}
* {
  box-sizing: border-box;
}
.reveal {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transform: translateY(10px);
  transition:
    grid-template-rows 320ms cubic-bezier(0.05, 0, 0, 1),
    opacity 260ms cubic-bezier(0.05, 0, 0, 1),
    transform 320ms cubic-bezier(0.05, 0, 0, 1);
}
.reveal.open {
  grid-template-rows: 1fr;
  opacity: 1;
  transform: none;
}
.reveal-inner {
  overflow: hidden;
  min-height: 0;
}
.panel {
  font-family: "Roboto", "Arial", sans-serif;
  margin: 12px 0;
  border-radius: 12px;
  background: var(--yt-spec-badge-chip-background, rgba(0, 0, 0, 0.05));
  color: var(--yt-spec-text-primary, #0f0f0f);
  overflow: hidden;
}
.panel[data-theme="dark"] {
  background: var(--yt-spec-badge-chip-background, rgba(255, 255, 255, 0.1));
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px 10px;
}
.pulse {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--yt-spec-call-to-action, #065fd4);
  animation: ll-pulse 2.4s ease-in-out infinite;
  flex: none;
}
.panel[data-theme="dark"] .pulse {
  background: var(--yt-spec-call-to-action, #3ea6ff);
}
@keyframes ll-pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(0.72); opacity: 0.6; }
}
.titles {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}
.title {
  font-size: 1.4rem;
  line-height: 2rem;
  font-weight: 500;
}
.caption {
  font-size: 1.2rem;
  line-height: 1.8rem;
  color: var(--yt-spec-text-secondary, #606060);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.panel[data-theme="dark"] .caption {
  color: var(--yt-spec-text-secondary, #aaa);
}
.dismiss {
  flex: none;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: transparent;
  color: var(--yt-spec-text-primary, inherit);
  cursor: pointer;
}
.dismiss:hover {
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.1));
}
.dismiss:focus-visible {
  outline: 2px solid var(--yt-spec-call-to-action, #065fd4);
  outline-offset: 1px;
}
.body {
  padding: 4px 16px 16px;
}
.ll-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  margin-top: 10px;
}
.ll-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 132px;
  flex: 1;
}
.ll-field > span {
  font-size: 1.1rem;
  line-height: 1.6rem;
  color: var(--yt-spec-text-secondary, #606060);
}
.panel[data-theme="dark"] .ll-field > span {
  color: var(--yt-spec-text-secondary, #aaa);
}
input[type="range"] {
  width: 100%;
  accent-color: var(--yt-spec-call-to-action, #065fd4);
  cursor: pointer;
  margin: 6px 0;
}
.panel[data-theme="dark"] input[type="range"] {
  accent-color: var(--yt-spec-call-to-action, #3ea6ff);
}
select,
input[type="number"] {
  font: inherit;
  font-size: 1.2rem;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.1));
  background: var(--yt-spec-base-background, #fff);
  color: var(--yt-spec-text-primary, #0f0f0f);
}
.panel[data-theme="dark"] select,
.panel[data-theme="dark"] input[type="number"] {
  background: var(--yt-spec-raised-background, #212121);
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.ll-btn {
  font: inherit;
  font-size: 1.2rem;
  font-weight: 500;
  border: none;
  border-radius: 18px;
  padding: 8px 16px;
  cursor: pointer;
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.05));
  color: var(--yt-spec-text-primary, #0f0f0f);
}
.ll-btn:hover {
  filter: brightness(0.96);
}
.panel[data-theme="dark"] .ll-btn {
  background: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.panel[data-theme="dark"] .ll-btn:hover {
  filter: brightness(1.15);
}
.ll-btn.primary {
  background: var(--yt-spec-call-to-action, #065fd4);
  color: #fff;
}
.panel[data-theme="dark"] .ll-btn.primary {
  background: var(--yt-spec-call-to-action, #3ea6ff);
  color: #0f0f0f;
}
.ll-btn:focus-visible,
select:focus-visible,
input:focus-visible {
  outline: 2px solid var(--yt-spec-call-to-action, #065fd4);
  outline-offset: 1px;
}
.ll-readout {
  font-size: 1.3rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.ll-stage {
  width: 100%;
  border-radius: 8px;
  background: var(--yt-spec-base-background, #fff);
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  overflow: hidden;
}
.panel[data-theme="dark"] .ll-stage {
  background: var(--yt-spec-raised-background, #181818);
  border-color: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
}
canvas {
  display: block;
  width: 100%;
}
.ll-code {
  font-family: "Roboto Mono", ui-monospace, monospace;
  font-size: 1.15rem;
  line-height: 1.7rem;
  white-space: pre;
  overflow-x: auto;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--yt-spec-base-background, #f9f9f9);
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  margin: 10px 0 0;
}
.panel[data-theme="dark"] .ll-code {
  background: var(--yt-spec-raised-background, #181818);
  border-color: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
}
@media (prefers-reduced-motion: reduce) {
  .reveal {
    transition: none;
  }
  .pulse {
    animation: none;
  }
}
`;
