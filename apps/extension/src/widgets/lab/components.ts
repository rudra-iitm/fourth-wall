import { AnimatedValue } from "./animated.js";

export interface HudChip {
  root: HTMLElement;
  setValue(text: string): void;
}

export interface HudLayer {
  root: HTMLElement;
  addChipCluster(position: "top-left" | "top-right"): HTMLElement;
  addChip(cluster: HTMLElement, label: string, initial?: string): HudChip;
  addToolbar(): HTMLElement;
}

export function createStage(heightPx: number, ariaLabel: string): {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  hud: HudLayer;
} {
  const stage = document.createElement("div");
  stage.className = "ll-stage fw-stage";
  const canvas = document.createElement("canvas");
  canvas.height = heightPx * devicePixelRatio;
  canvas.style.height = `${heightPx}px`;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", ariaLabel);
  stage.appendChild(canvas);

  const hudRoot = document.createElement("div");
  hudRoot.className = "fw-hud";
  stage.appendChild(hudRoot);

  const hud: HudLayer = {
    root: hudRoot,
    addChipCluster(position) {
      const cluster = document.createElement("div");
      cluster.className = `fw-hud-cluster ${position === "top-left" ? "tl" : "tr"}`;
      hudRoot.appendChild(cluster);
      return cluster;
    },
    addChip(cluster, label, initial = "—") {
      const chip = document.createElement("div");
      chip.className = "fw-glass fw-hud-chip";
      const labelEl = document.createElement("span");
      labelEl.className = "fw-hud-label";
      labelEl.textContent = label;
      const valueEl = document.createElement("span");
      valueEl.className = "fw-hud-value";
      valueEl.textContent = initial;
      chip.append(labelEl, valueEl);
      cluster.appendChild(chip);
      return {
        root: chip,
        setValue(text: string) {
          valueEl.textContent = text;
        },
      };
    },
    addToolbar() {
      const toolbar = document.createElement("div");
      toolbar.className = "fw-glass fw-hud-toolbar";
      hudRoot.appendChild(toolbar);
      return toolbar;
    },
  };

  return { stage, canvas, hud };
}

export function iconButton(
  label: string,
  icon: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "fw-icon-btn";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.innerHTML = icon;
  button.addEventListener("click", onClick);
  return button;
}

export interface ParameterCard {
  root: HTMLElement;
  input: HTMLInputElement;
  setValue(value: number): void;
}

export function parameterCard(
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
  format: (value: number) => string,
  onInput: (value: number) => void,
): ParameterCard {
  const root = document.createElement("label");
  root.className = "fw-card";
  const labelEl = document.createElement("span");
  labelEl.className = "fw-card-label";
  labelEl.textContent = label;
  const valueEl = document.createElement("span");
  valueEl.className = "fw-card-value";
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.setAttribute("aria-label", label);
  const render = (current: number, animate: boolean) => {
    valueEl.textContent = format(current);
    const fill = max === min ? 0 : ((current - min) / (max - min)) * 100;
    input.style.setProperty("--fw-fill", `${fill}%`);
    if (animate) {
      valueEl.classList.remove("bump");
      void valueEl.offsetWidth;
      valueEl.classList.add("bump");
    }
  };
  input.addEventListener("input", () => {
    const parsed = Number.parseFloat(input.value);
    render(parsed, true);
    onInput(parsed);
  });
  render(value, false);
  root.append(labelEl, valueEl, input);
  return {
    root,
    input,
    setValue(next: number) {
      input.value = String(next);
      render(next, true);
    },
  };
}

export interface SelectCard {
  root: HTMLElement;
  select: HTMLSelectElement;
  setValue(value: string): void;
}

export function selectCard(
  label: string,
  options: readonly string[],
  value: string,
  onChange: (value: string) => void,
): SelectCard {
  const root = document.createElement("label");
  root.className = "fw-card";
  const labelEl = document.createElement("span");
  labelEl.className = "fw-card-label";
  labelEl.textContent = label;
  const select = document.createElement("select");
  select.setAttribute("aria-label", label);
  for (const option of options) {
    const el = document.createElement("option");
    el.value = option;
    el.textContent = option;
    select.appendChild(el);
  }
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  root.append(labelEl, select);
  return {
    root,
    select,
    setValue(next: string) {
      select.value = next;
    },
  };
}

export function parameterGrid(...cards: HTMLElement[]): HTMLElement {
  const grid = document.createElement("div");
  grid.className = "fw-grid";
  grid.append(...cards);
  return grid;
}

export interface SegmentedControl {
  root: HTMLElement;
  setValue(value: string): void;
}

export function segmentedControl(
  label: string,
  options: Array<{ label: string; value: string }>,
  initial: string,
  onChange: (value: string) => void,
): SegmentedControl {
  const root = document.createElement("div");
  root.className = "fw-card fw-segment-card";
  const labelEl = document.createElement("span");
  labelEl.className = "fw-card-label";
  labelEl.textContent = label;
  const track = document.createElement("div");
  track.className = "fw-segmented";
  track.setAttribute("role", "radiogroup");
  track.setAttribute("aria-label", label);
  const thumb = document.createElement("span");
  thumb.className = "fw-segment-thumb";
  track.appendChild(thumb);
  const buttons: HTMLButtonElement[] = [];

  const select = (value: string, notify: boolean) => {
    const index = options.findIndex((option) => option.value === value);
    if (index < 0) {
      thumb.style.opacity = "0";
      buttons.forEach((button) => {
        button.classList.remove("active");
        button.setAttribute("aria-checked", "false");
      });
      return;
    }
    thumb.style.opacity = "1";
    thumb.style.width = `calc((100% - 8px) / ${options.length})`;
    thumb.style.transform = `translateX(${index * 100}%)`;
    buttons.forEach((button, buttonIndex) => {
      const active = buttonIndex === index;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
    });
    if (notify) onChange(value);
  };

  options.forEach((option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fw-segment-option";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", "false");
    button.textContent = option.label;
    button.addEventListener("click", () => select(option.value, true));
    buttons.push(button);
    track.appendChild(button);
  });

  root.append(labelEl, track);
  select(initial, false);
  return {
    root,
    setValue(value: string) {
      select(value, false);
    },
  };
}

export interface MetricDefinition {
  key: string;
  label: string;
  format: (value: number) => string;
  smoothing?: number;
}

export interface StatsPanel {
  root: HTMLElement;
  set(key: string, value: number): void;
  tick(): void;
}

export function statsPanel(metrics: MetricDefinition[]): StatsPanel {
  const root = document.createElement("div");
  root.className = "fw-stats";
  const cells = new Map<string, { value: AnimatedValue; el: HTMLElement; format: (v: number) => string }>();
  for (const metric of metrics) {
    const cell = document.createElement("div");
    cell.className = "fw-stat";
    const labelEl = document.createElement("span");
    labelEl.className = "fw-stat-label";
    labelEl.textContent = metric.label;
    const valueEl = document.createElement("span");
    valueEl.className = "fw-stat-value";
    valueEl.textContent = "—";
    cell.append(valueEl, labelEl);
    root.appendChild(cell);
    cells.set(metric.key, {
      value: new AnimatedValue(0, metric.smoothing ?? 0.2),
      el: valueEl,
      format: metric.format,
    });
  }
  return {
    root,
    set(key, value) {
      cells.get(key)?.value.set(value);
    },
    tick() {
      for (const cell of cells.values()) {
        cell.el.textContent = cell.format(cell.value.tick());
      }
    },
  };
}

export interface EnergyBar {
  root: HTMLElement;
  set(potential: number, kinetic: number): void;
}

export function energyBar(): EnergyBar {
  const root = document.createElement("div");
  root.className = "fw-energy";
  const track = document.createElement("div");
  track.className = "fw-energy-track";
  const potentialEl = document.createElement("span");
  potentialEl.className = "fw-energy-pe";
  const kineticEl = document.createElement("span");
  kineticEl.className = "fw-energy-ke";
  track.append(potentialEl, kineticEl);
  const legend = document.createElement("div");
  legend.className = "fw-energy-legend";
  legend.innerHTML = `<span><i class="pe"></i>Potential</span><span><i class="ke"></i>Kinetic</span>`;
  root.append(track, legend);
  return {
    root,
    set(potential, kinetic) {
      const total = Math.max(1e-9, potential + kinetic);
      potentialEl.style.width = `${(potential / total) * 100}%`;
      kineticEl.style.width = `${(kinetic / total) * 100}%`;
    },
  };
}

export function collapsibleSection(title: string, content: HTMLElement, open = false): HTMLElement {
  const root = document.createElement("section");
  root.className = "fw-collapsible";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "fw-collapsible-toggle";
  toggle.setAttribute("aria-expanded", String(open));
  toggle.innerHTML = `<span>${title}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z"/></svg>`;
  const region = document.createElement("div");
  region.className = "fw-collapsible-region";
  const inner = document.createElement("div");
  inner.className = "fw-collapsible-inner";
  inner.appendChild(content);
  region.appendChild(inner);
  if (open) root.classList.add("open");
  toggle.addEventListener("click", () => {
    const nowOpen = !root.classList.contains("open");
    root.classList.toggle("open", nowOpen);
    toggle.setAttribute("aria-expanded", String(nowOpen));
  });
  root.append(toggle, region);
  return root;
}
