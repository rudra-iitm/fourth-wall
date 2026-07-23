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
  transform: translateY(14px) scale(0.985);
  transition:
    grid-template-rows 420ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 320ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 480ms cubic-bezier(0.34, 1.4, 0.5, 1);
  will-change: transform, opacity;
}
.reveal.open {
  grid-template-rows: 1fr;
  opacity: 1;
  transform: none;
}
.reveal.closing {
  grid-template-rows: 0fr;
  opacity: 0;
  transform: translateY(-6px) scale(0.99);
  transition:
    grid-template-rows 300ms cubic-bezier(0.55, 0, 0.55, 0.2),
    opacity 220ms ease,
    transform 300ms cubic-bezier(0.55, 0, 0.55, 0.2);
}
.reveal-inner {
  overflow: hidden;
  min-height: 0;
}
.panel {
  font-family: "Roboto", "Arial", sans-serif;
  margin: 12px 0;
  border-radius: 14px;
  position: relative;
  background: var(--yt-spec-badge-chip-background, rgba(0, 0, 0, 0.05));
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  color: var(--yt-spec-text-primary, #0f0f0f);
  overflow: hidden;
  transition: border-color 200ms ease, box-shadow 300ms ease;
}
.panel:hover {
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.08);
}
.panel[data-theme="dark"] {
  background: var(--yt-spec-badge-chip-background, rgba(255, 255, 255, 0.1));
  border-color: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.panel[data-theme="dark"]:hover {
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
}
.panel::before {
  content: "";
  position: absolute;
  inset: 0 0 auto 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--yt-spec-call-to-action, #065fd4) 30%, #7c3aed 70%, transparent);
  opacity: 0;
  transition: opacity 600ms ease;
}
.reveal.open .panel::before {
  opacity: 0.9;
  animation: fw-sheen 3.2s ease-in-out 1;
}
@keyframes fw-sheen {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 16px 10px;
}
.reveal.open .head {
  animation: fw-rise 440ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.reveal.open .body {
  animation: fw-rise 520ms cubic-bezier(0.22, 1, 0.36, 1) 70ms both;
}
@keyframes fw-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
.pulse-wrap {
  position: relative;
  width: 10px;
  height: 10px;
  flex: none;
}
.pulse {
  position: absolute;
  inset: 1px;
  border-radius: 50%;
  background: var(--yt-spec-call-to-action, #065fd4);
}
.pulse-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1.5px solid var(--yt-spec-call-to-action, #065fd4);
  animation: fw-ring 2.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}
.panel[data-theme="dark"] .pulse,
.panel[data-theme="dark"] .pulse-ring {
  background-color: var(--yt-spec-call-to-action, #3ea6ff);
  border-color: var(--yt-spec-call-to-action, #3ea6ff);
}
.panel[data-theme="dark"] .pulse-ring {
  background: transparent;
}
@keyframes fw-ring {
  0% { transform: scale(0.6); opacity: 0.9; }
  70% { transform: scale(2.2); opacity: 0; }
  100% { transform: scale(2.2); opacity: 0; }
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
  letter-spacing: 0.01em;
}
.caption {
  font-size: 1.2rem;
  line-height: 1.8rem;
  color: var(--yt-spec-text-secondary, #606060);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: opacity 180ms ease, transform 180ms ease;
}
.caption.swap {
  opacity: 0;
  transform: translateY(4px);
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
  transition: background 150ms ease, transform 150ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.dismiss:hover {
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.1));
  transform: rotate(90deg);
}
.dismiss:active {
  transform: rotate(90deg) scale(0.88);
}
.dismiss:focus-visible {
  outline: 2px solid var(--yt-spec-call-to-action, #065fd4);
  outline-offset: 1px;
}
.body {
  padding: 4px 16px 16px;
}
.fw-timeline {
  display: none;
  position: relative;
  margin: 0 16px 6px;
  height: 14px;
  align-items: center;
}
.fw-timeline.visible {
  display: flex;
  animation: fw-rise 360ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.fw-timeline-track {
  position: relative;
  width: 100%;
  height: 5px;
  border-radius: 3px;
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  overflow: hidden;
  transition: height 150ms ease;
}
.fw-timeline:hover .fw-timeline-track {
  height: 9px;
}
.fw-timeline-seg {
  position: absolute;
  top: 0;
  bottom: 0;
  border: none;
  padding: 0;
  cursor: pointer;
  opacity: 0.85;
  transition: opacity 150ms ease;
}
.fw-timeline-seg:disabled {
  cursor: default;
  background: transparent;
}
.fw-timeline-seg:hover:not(:disabled) {
  opacity: 1;
}
.fw-timeline-seg:focus-visible {
  outline: 2px solid var(--yt-spec-call-to-action, #065fd4);
  outline-offset: 1px;
}
.fw-timeline-marker {
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 2.5px;
  border-radius: 2px;
  background: var(--yt-spec-text-primary, #0f0f0f);
  box-shadow: 0 0 4px rgba(0, 0, 0, 0.4);
  pointer-events: none;
  transition: left 500ms linear;
}
.panel[data-theme="dark"] .fw-timeline-marker {
  background: #ffffff;
}
.ll-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  align-items: center;
  margin-top: 12px;
}
.ll-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 136px;
  flex: 1;
}
.ll-field > span {
  font-size: 1.1rem;
  line-height: 1.6rem;
  color: var(--yt-spec-text-secondary, #606060);
  transition: color 150ms ease;
}
.ll-field:hover > span,
.ll-field:focus-within > span {
  color: var(--yt-spec-text-primary, #0f0f0f);
}
.panel[data-theme="dark"] .ll-field > span {
  color: var(--yt-spec-text-secondary, #aaa);
}
.panel[data-theme="dark"] .ll-field:hover > span,
.panel[data-theme="dark"] .ll-field:focus-within > span {
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.ll-field > span b {
  font-weight: 500;
  color: var(--yt-spec-text-primary, #0f0f0f);
  font-variant-numeric: tabular-nums;
  display: inline-block;
}
.panel[data-theme="dark"] .ll-field > span b {
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.ll-field > span b.bump {
  animation: fw-bump 240ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
@keyframes fw-bump {
  0% { transform: scale(1); }
  40% { transform: scale(1.18); }
  100% { transform: scale(1); }
}
input[type="range"] {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  height: 22px;
  margin: 4px 0;
  background: transparent;
  cursor: pointer;
  --fw-fill: 50%;
}
input[type="range"]::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(
    to right,
    var(--yt-spec-call-to-action, #065fd4) 0% var(--fw-fill),
    var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.12)) var(--fw-fill) 100%
  );
  transition: height 150ms ease;
}
input[type="range"]:hover::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: 3px;
}
input[type="range"]::-webkit-slider-thumb {
  appearance: none;
  -webkit-appearance: none;
  width: 14px;
  height: 14px;
  margin-top: -5px;
  border-radius: 50%;
  background: var(--yt-spec-call-to-action, #065fd4);
  border: 2.5px solid var(--yt-spec-base-background, #fff);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
  transition: transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
input[type="range"]:hover::-webkit-slider-thumb {
  transform: scale(1.25);
}
input[type="range"]:active::-webkit-slider-thumb {
  transform: scale(1.45);
}
input[type="range"]:hover::-webkit-slider-thumb {
  margin-top: -4px;
}
.panel[data-theme="dark"] input[type="range"]::-webkit-slider-runnable-track {
  background: linear-gradient(
    to right,
    var(--yt-spec-call-to-action, #3ea6ff) 0% var(--fw-fill),
    var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.2)) var(--fw-fill) 100%
  );
}
.panel[data-theme="dark"] input[type="range"]::-webkit-slider-thumb {
  background: var(--yt-spec-call-to-action, #3ea6ff);
  border-color: var(--yt-spec-raised-background, #212121);
}
input[type="range"]:focus-visible {
  outline: 2px solid var(--yt-spec-call-to-action, #065fd4);
  outline-offset: 2px;
  border-radius: 4px;
}
select,
input[type="number"] {
  font: inherit;
  font-size: 1.2rem;
  padding: 7px 28px 7px 10px;
  border-radius: 10px;
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.12));
  background-color: var(--yt-spec-base-background, #fff);
  color: var(--yt-spec-text-primary, #0f0f0f);
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5 11 1.5' stroke='%23909090' stroke-width='1.8' fill='none' stroke-linecap='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 9px center;
  cursor: pointer;
  transition: border-color 150ms ease, box-shadow 150ms ease, transform 100ms ease;
}
select:hover {
  border-color: var(--yt-spec-call-to-action, #065fd4);
}
select:active {
  transform: scale(0.985);
}
.panel[data-theme="dark"] select,
.panel[data-theme="dark"] input[type="number"] {
  background-color: var(--yt-spec-raised-background, #212121);
  color: var(--yt-spec-text-primary, #f1f1f1);
  border-color: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.2));
}
.panel[data-theme="dark"] select:hover {
  border-color: var(--yt-spec-call-to-action, #3ea6ff);
}
.ll-btn {
  font: inherit;
  font-size: 1.2rem;
  font-weight: 500;
  border: none;
  border-radius: 18px;
  padding: 8px 18px;
  cursor: pointer;
  position: relative;
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.05));
  color: var(--yt-spec-text-primary, #0f0f0f);
  transition:
    transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1),
    background 150ms ease,
    box-shadow 200ms ease,
    filter 150ms ease;
}
.ll-btn:hover {
  transform: translateY(-1px);
  filter: brightness(0.95);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}
.ll-btn:active {
  transform: translateY(0) scale(0.94);
  box-shadow: none;
}
.panel[data-theme="dark"] .ll-btn {
  background: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.panel[data-theme="dark"] .ll-btn:hover {
  filter: brightness(1.2);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
}
.ll-btn.primary {
  background: var(--yt-spec-call-to-action, #065fd4);
  color: #fff;
  box-shadow: 0 1px 6px rgba(6, 95, 212, 0.35);
}
.ll-btn.primary:hover {
  box-shadow: 0 3px 14px rgba(6, 95, 212, 0.45);
  filter: brightness(1.08);
}
.panel[data-theme="dark"] .ll-btn.primary {
  background: var(--yt-spec-call-to-action, #3ea6ff);
  color: #0f0f0f;
  box-shadow: 0 1px 6px rgba(62, 166, 255, 0.3);
}
.ll-btn.success {
  background: #2ba640;
  color: #fff;
}
.panel[data-theme="dark"] .ll-btn.success {
  background: #2ba640;
  color: #fff;
}
.ll-btn.working {
  animation: fw-working 1.4s ease-in-out infinite;
}
@keyframes fw-working {
  0%, 100% { box-shadow: 0 0 0 0 rgba(6, 95, 212, 0.35); }
  50% { box-shadow: 0 0 0 6px rgba(6, 95, 212, 0); }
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
  display: inline-block;
}
.ll-readout.fw-hero {
  font-size: 2rem;
  line-height: 2.4rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  background: linear-gradient(94deg, #1a73e8 0%, #7c3aed 55%, #d93aa5 110%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  margin-left: auto;
}
.panel[data-theme="dark"] .ll-readout.fw-hero {
  background: linear-gradient(94deg, #4fa8ff 0%, #a78bfa 55%, #f28bcb 110%);
  -webkit-background-clip: text;
  background-clip: text;
}
.fw-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 12px;
}
.fw-chips-label {
  font-size: 1.1rem;
  color: var(--yt-spec-text-secondary, #606060);
  margin-right: 2px;
}
.panel[data-theme="dark"] .fw-chips-label {
  color: var(--yt-spec-text-secondary, #aaa);
}
.fw-chip {
  font: inherit;
  font-size: 1.15rem;
  font-weight: 500;
  border: none;
  border-radius: 8px;
  padding: 6px 12px;
  cursor: pointer;
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.05));
  color: var(--yt-spec-text-primary, #0f0f0f);
  transition:
    transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1),
    background 150ms ease,
    color 150ms ease,
    box-shadow 200ms ease;
}
.fw-chip:hover {
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14);
}
.fw-chip:active {
  transform: scale(0.94);
}
.fw-chip.active {
  background: var(--yt-spec-text-primary, #0f0f0f);
  color: var(--yt-spec-base-background, #fff);
}
.panel[data-theme="dark"] .fw-chip {
  background: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.panel[data-theme="dark"] .fw-chip.active {
  background: var(--yt-spec-text-primary, #f1f1f1);
  color: #0f0f0f;
}
.fw-chip:focus-visible {
  outline: 2px solid var(--yt-spec-call-to-action, #065fd4);
  outline-offset: 1px;
}
.ll-btn svg {
  width: 15px;
  height: 15px;
  vertical-align: -2px;
  margin-right: 6px;
  fill: currentColor;
}
.ll-readout.bump {
  animation: fw-bump 240ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.ll-stage {
  width: 100%;
  border-radius: 10px;
  background: var(--yt-spec-base-background, #fff);
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  overflow: hidden;
  transition: border-color 200ms ease;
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
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--yt-spec-base-background, #f9f9f9);
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  margin: 12px 0 0;
  tab-size: 2;
}
.panel[data-theme="dark"] .ll-code {
  background: var(--yt-spec-raised-background, #181818);
  border-color: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
}
.ll-code .k {
  color: #7c3aed;
}
.ll-code .v {
  color: #065fd4;
}
.panel[data-theme="dark"] .ll-code .k {
  color: #b794f6;
}
.panel[data-theme="dark"] .ll-code .v {
  color: #3ea6ff;
}
.fw-stage {
  position: relative;
}
.fw-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.fw-glass {
  background: rgba(255, 255, 255, 0.55);
  backdrop-filter: blur(14px) saturate(1.4);
  -webkit-backdrop-filter: blur(14px) saturate(1.4);
  border: 1px solid rgba(0, 0, 0, 0.08);
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.10);
}
.panel[data-theme="dark"] .fw-glass {
  background: rgba(28, 28, 32, 0.55);
  border-color: rgba(255, 255, 255, 0.14);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
}
.fw-hud-cluster {
  position: absolute;
  top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
}
.fw-hud-cluster.tl {
  left: 12px;
}
.fw-hud-cluster.tr {
  right: 12px;
  align-items: flex-end;
}
.fw-hud-chip {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 12px;
  animation: fw-chip-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.fw-hud-cluster .fw-hud-chip:nth-child(2) {
  animation-delay: 60ms;
}
.fw-hud-cluster .fw-hud-chip:nth-child(3) {
  animation-delay: 120ms;
}
@keyframes fw-chip-in {
  from { opacity: 0; transform: translateY(-8px); }
  to { opacity: 1; transform: none; }
}
.fw-hud-label {
  font-size: 1rem;
  line-height: 1.4rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--yt-spec-text-secondary, #606060);
}
.panel[data-theme="dark"] .fw-hud-label {
  color: var(--yt-spec-text-secondary, #aaa);
}
.fw-hud-value {
  font-size: 1.3rem;
  line-height: 1.7rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--yt-spec-text-primary, #0f0f0f);
}
.panel[data-theme="dark"] .fw-hud-value {
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.fw-hud-value.fw-hero,
.ll-readout.fw-hud-value {
  font-size: 1.7rem;
  line-height: 2rem;
  font-weight: 600;
}
.fw-hud-toolbar {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  display: flex;
  gap: 4px;
  padding: 6px;
  border-radius: 999px;
  pointer-events: auto;
  animation: fw-toolbar-in 480ms cubic-bezier(0.34, 1.4, 0.5, 1) 120ms both;
}
@keyframes fw-toolbar-in {
  from { opacity: 0; transform: translateX(-50%) translateY(12px); }
  to { opacity: 1; transform: translateX(-50%); }
}
.fw-icon-btn {
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: transparent;
  color: var(--yt-spec-text-primary, #0f0f0f);
  cursor: pointer;
  position: relative;
  overflow: hidden;
  transition: background 150ms ease, transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.panel[data-theme="dark"] .fw-icon-btn {
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.fw-icon-btn svg {
  width: 20px;
  height: 20px;
  fill: currentColor;
}
.fw-icon-btn:hover {
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  transform: translateY(-1px);
}
.fw-icon-btn:active {
  transform: scale(0.9);
}
.fw-icon-btn::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: currentColor;
  opacity: 0;
  transform: scale(0);
  transition: transform 320ms ease, opacity 420ms ease;
}
.fw-icon-btn:active::after {
  opacity: 0.14;
  transform: scale(1.4);
  transition: transform 0ms, opacity 0ms;
}
.fw-icon-btn.on {
  background: var(--yt-spec-call-to-action, #065fd4);
  color: #fff;
}
.panel[data-theme="dark"] .fw-icon-btn.on {
  background: var(--yt-spec-call-to-action, #3ea6ff);
  color: #0f0f0f;
}
.fw-icon-btn:focus-visible {
  outline: 2px solid var(--yt-spec-call-to-action, #065fd4);
  outline-offset: 2px;
}
.fw-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin-top: 12px;
}
.fw-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px 10px;
  border-radius: 12px;
  background: var(--yt-spec-base-background, #fff);
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  transition:
    transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 200ms ease,
    border-color 200ms ease;
}
.fw-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.10);
  border-color: rgba(6, 95, 212, 0.35);
}
.panel[data-theme="dark"] .fw-card {
  background: var(--yt-spec-raised-background, #212121);
  border-color: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
}
.panel[data-theme="dark"] .fw-card:hover {
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.5);
  border-color: rgba(62, 166, 255, 0.4);
}
.fw-card-label {
  font-size: 1rem;
  line-height: 1.5rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--yt-spec-text-secondary, #606060);
}
.panel[data-theme="dark"] .fw-card-label {
  color: var(--yt-spec-text-secondary, #aaa);
}
.fw-card-value {
  font-size: 1.7rem;
  line-height: 2.2rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  display: inline-block;
}
.fw-card-value.bump {
  animation: fw-bump 240ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.fw-card input[type="range"] {
  margin: 2px 0 0;
}
.fw-segment-card {
  gap: 8px;
}
.fw-segmented {
  position: relative;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  padding: 4px;
  border-radius: 10px;
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.06));
}
.fw-segment-thumb {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  border-radius: 8px;
  background: var(--yt-spec-base-background, #fff);
  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.18);
  transition: transform 260ms cubic-bezier(0.34, 1.3, 0.5, 1), opacity 150ms ease;
}
.panel[data-theme="dark"] .fw-segment-thumb {
  background: rgba(255, 255, 255, 0.16);
}
.fw-segment-option {
  position: relative;
  font: inherit;
  font-size: 1.1rem;
  font-weight: 500;
  border: none;
  background: transparent;
  padding: 7px 4px;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--yt-spec-text-secondary, #606060);
  transition: color 180ms ease;
}
.fw-segment-option.active {
  color: var(--yt-spec-text-primary, #0f0f0f);
}
.panel[data-theme="dark"] .fw-segment-option {
  color: var(--yt-spec-text-secondary, #aaa);
}
.panel[data-theme="dark"] .fw-segment-option.active {
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.fw-segment-option:focus-visible {
  outline: 2px solid var(--yt-spec-call-to-action, #065fd4);
  outline-offset: -2px;
}
.fw-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 10px;
}
.fw-stat {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--yt-spec-base-background, #fff);
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.06));
}
.panel[data-theme="dark"] .fw-stat {
  background: var(--yt-spec-raised-background, #1f1f1f);
  border-color: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.08));
}
.fw-stat-value {
  font-size: 1.45rem;
  line-height: 2rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.fw-stat-label {
  font-size: 0.95rem;
  line-height: 1.4rem;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--yt-spec-text-secondary, #606060);
}
.panel[data-theme="dark"] .fw-stat-label {
  color: var(--yt-spec-text-secondary, #aaa);
}
.fw-energy {
  margin-top: 10px;
}
.fw-energy-track {
  display: flex;
  height: 8px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
}
.fw-energy-pe,
.fw-energy-ke {
  height: 100%;
  transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.fw-energy-pe {
  background: linear-gradient(90deg, #7c3aed, #a78bfa);
}
.fw-energy-ke {
  background: linear-gradient(90deg, #0d9488, #2dd4bf);
}
.fw-energy-legend {
  display: flex;
  gap: 16px;
  margin-top: 6px;
  font-size: 1.05rem;
  color: var(--yt-spec-text-secondary, #606060);
}
.panel[data-theme="dark"] .fw-energy-legend {
  color: var(--yt-spec-text-secondary, #aaa);
}
.fw-energy-legend i {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  margin-right: 6px;
}
.fw-energy-legend i.pe {
  background: #a78bfa;
}
.fw-energy-legend i.ke {
  background: #2dd4bf;
}
.fw-collapsible {
  margin-top: 12px;
  border-radius: 12px;
  border: 1px solid var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.08));
  overflow: hidden;
}
.panel[data-theme="dark"] .fw-collapsible {
  border-color: var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1));
}
.fw-collapsible-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font: inherit;
  font-size: 1.2rem;
  font-weight: 500;
  padding: 12px 14px;
  border: none;
  background: transparent;
  color: var(--yt-spec-text-primary, #0f0f0f);
  cursor: pointer;
  transition: background 150ms ease;
}
.fw-collapsible-toggle:hover {
  background: var(--yt-spec-10-percent-layer, rgba(0, 0, 0, 0.04));
}
.panel[data-theme="dark"] .fw-collapsible-toggle {
  color: var(--yt-spec-text-primary, #f1f1f1);
}
.fw-collapsible-toggle svg {
  width: 18px;
  height: 18px;
  fill: currentColor;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}
.fw-collapsible.open .fw-collapsible-toggle svg {
  transform: rotate(180deg);
}
.fw-collapsible-region {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 320ms cubic-bezier(0.22, 1, 0.36, 1);
}
.fw-collapsible.open .fw-collapsible-region {
  grid-template-rows: 1fr;
}
.fw-collapsible-inner {
  overflow: hidden;
  min-height: 0;
  padding: 0 14px;
}
.fw-collapsible.open .fw-collapsible-inner {
  padding: 2px 14px 14px;
}
@media (prefers-reduced-motion: reduce) {
  .reveal,
  .reveal.closing {
    transition: opacity 200ms ease;
    transform: none;
  }
  .reveal.open .head,
  .reveal.open .body {
    animation: none;
  }
  .pulse-ring,
  .reveal.open .panel::before {
    animation: none;
  }
  .ll-btn,
  .dismiss,
  input[type="range"]::-webkit-slider-thumb {
    transition: none;
  }
  .fw-hud-chip,
  .fw-hud-toolbar {
    animation: none;
  }
  .fw-card,
  .fw-segment-thumb,
  .fw-collapsible-region,
  .fw-energy-pe,
  .fw-energy-ke,
  .fw-chip,
  .fw-icon-btn {
    transition: none;
  }
  .ll-btn.working {
    animation: none;
  }
  .fw-timeline-marker,
  .fw-timeline-track {
    transition: none;
  }
  .fw-timeline.visible {
    animation: none;
  }
}
`;
