import type { PendulumParams, Theme, WidgetParams } from "../shared/spec.js";
import { actionButton, controlsRow, readout, sliderField, type SliderField } from "./controls.js";
import type { WidgetModule } from "./types.js";

const CANVAS_HEIGHT = 300;
const PHYSICS_DT = 1 / 240;

const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
const RESET_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>`;

const GRAVITY_PRESETS = [
  { label: "Moon", value: 1.6 },
  { label: "Earth", value: 9.8 },
  { label: "Jupiter", value: 24.8 },
];

interface PendulumState {
  angle: number;
  velocity: number;
}

function defaultParams(): PendulumParams {
  return { lengthMeters: 1, massKg: 1, gravity: 9.8, damping: 0.05, initialAngleDeg: 30 };
}

function asPendulumParams(params: WidgetParams): PendulumParams {
  const merged = { ...defaultParams(), ...(params as Partial<PendulumParams>) };
  return {
    lengthMeters: Math.min(5, Math.max(0.1, merged.lengthMeters)),
    massKg: Math.min(10, Math.max(0.1, merged.massKg)),
    gravity: Math.min(25, Math.max(1, merged.gravity)),
    damping: Math.min(1, Math.max(0, merged.damping)),
    initialAngleDeg: Math.min(75, Math.max(5, merged.initialAngleDeg)),
  };
}

export function createPendulumWidget(): WidgetModule {
  let params = defaultParams();
  let theme: Theme = "dark";
  let state: PendulumState = { angle: 0, velocity: 0 };
  let running = true;
  let dragging = false;
  let rafId = 0;
  let lastFrame = 0;
  let accumulator = 0;

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  let periodEl: HTMLElement;
  let playButton: HTMLButtonElement;
  let lengthSlider: SliderField;
  let massSlider: SliderField;
  let gravitySlider: SliderField;
  let dampingSlider: SliderField;
  const gravityChips: HTMLButtonElement[] = [];

  function resetSwing(): void {
    state = { angle: (params.initialAngleDeg * Math.PI) / 180, velocity: 0 };
  }

  function amplitude(): number {
    const { gravity, lengthMeters } = params;
    const energyRatio =
      1 - Math.cos(state.angle) + (lengthMeters * state.velocity * state.velocity) / (2 * gravity);
    return Math.acos(Math.min(1, Math.max(-1, 1 - energyRatio)));
  }

  function periodSeconds(): number {
    const base = 2 * Math.PI * Math.sqrt(params.lengthMeters / params.gravity);
    const a = amplitude();
    return base * (1 + (a * a) / 16 + (11 * a ** 4) / 3072);
  }

  function acceleration(angle: number, velocity: number): number {
    return -(params.gravity / params.lengthMeters) * Math.sin(angle) - params.damping * velocity;
  }

  function stepPhysics(dt: number): void {
    const k1v = acceleration(state.angle, state.velocity);
    const k1x = state.velocity;
    const k2v = acceleration(state.angle + (k1x * dt) / 2, state.velocity + (k1v * dt) / 2);
    const k2x = state.velocity + (k1v * dt) / 2;
    const k3v = acceleration(state.angle + (k2x * dt) / 2, state.velocity + (k2v * dt) / 2);
    const k3x = state.velocity + (k2v * dt) / 2;
    const k4v = acceleration(state.angle + k3x * dt, state.velocity + k3v * dt);
    const k4x = state.velocity + k3v * dt;
    state.angle += ((k1x + 2 * k2x + 2 * k3x + k4x) / 6) * dt;
    state.velocity += ((k1v + 2 * k2v + 2 * k3v + k4v) / 6) * dt;
  }

  const trail: Array<{ x: number; y: number }> = [];

  function colors() {
    return theme === "dark"
      ? {
          rod: "#9a9a9a",
          bobInner: "#7cc4ff",
          bobOuter: "#1e88e5",
          pivot: "#b0b0b0",
          arc: "rgba(62,166,255,0.22)",
          trailColor: "62,166,255",
          grid: "rgba(255,255,255,0.055)",
          plumb: "rgba(255,255,255,0.16)",
          glow: "rgba(62,166,255,0.55)",
          ambient: "rgba(62,120,255,0.07)",
          textStrong: "rgba(255,255,255,0.82)",
          textSoft: "rgba(255,255,255,0.45)",
          chipBg: "rgba(255,255,255,0.09)",
          protractor: "rgba(167,139,250,0.85)",
        }
      : {
          rod: "#6f6f6f",
          bobInner: "#4a9bff",
          bobOuter: "#0b57c9",
          pivot: "#565656",
          arc: "rgba(6,95,212,0.18)",
          trailColor: "6,95,212",
          grid: "rgba(0,0,0,0.05)",
          plumb: "rgba(0,0,0,0.18)",
          glow: "rgba(6,95,212,0.35)",
          ambient: "rgba(26,115,232,0.06)",
          textStrong: "rgba(15,15,15,0.82)",
          textSoft: "rgba(15,15,15,0.45)",
          chipBg: "rgba(0,0,0,0.05)",
          protractor: "rgba(124,58,237,0.85)",
        };
  }

  function stageScale(height: number): number {
    return (height - 116) / Math.max(1.55, params.lengthMeters * 1.12);
  }

  function drawBackdrop(width: number, height: number, pivotX: number, pivotY: number): void {
    if (!context) return;
    const palette = colors();
    const ambient = context.createRadialGradient(
      pivotX,
      height * 0.55,
      20,
      pivotX,
      height * 0.55,
      Math.max(width, height) * 0.55,
    );
    ambient.addColorStop(0, palette.ambient);
    ambient.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = ambient;
    context.fillRect(0, 0, width, height);

    context.fillStyle = palette.grid;
    for (let x = 14; x < width; x += 26) {
      for (let y = 14; y < height; y += 26) {
        context.beginPath();
        context.arc(x, y, 1, 0, Math.PI * 2);
        context.fill();
      }
    }

    context.strokeStyle = palette.plumb;
    context.setLineDash([3, 6]);
    context.beginPath();
    context.moveTo(pivotX, pivotY);
    context.lineTo(pivotX, height - 26);
    context.stroke();
    context.setLineDash([]);
  }

  function drawProtractor(pivotX: number, pivotY: number): void {
    if (!context) return;
    const palette = colors();
    const radius = 40;
    context.strokeStyle = palette.protractor;
    context.lineWidth = 2;
    context.lineCap = "round";
    context.beginPath();
    if (state.angle >= 0) {
      context.arc(pivotX, pivotY, radius, Math.PI / 2, Math.PI / 2 + state.angle);
    } else {
      context.arc(pivotX, pivotY, radius, Math.PI / 2 + state.angle, Math.PI / 2);
    }
    context.stroke();
    context.lineWidth = 1;
    const degrees = Math.round((state.angle * 180) / Math.PI);
    context.font = "500 12px Roboto, Arial, sans-serif";
    context.fillStyle = palette.textStrong;
    const side = state.angle >= 0 ? 1 : -1;
    context.textAlign = side > 0 ? "left" : "right";
    context.fillText(
      `${Math.abs(degrees)}°`,
      pivotX + side * (radius + 10) * Math.sin(Math.abs(state.angle) / 2 + 0.2),
      pivotY + (radius + 14) * Math.cos(state.angle / 2),
    );
  }

  function drawStatChip(width: number): void {
    if (!context) return;
    const palette = colors();
    const omega = Math.abs(state.velocity);
    const text = `θ ${Math.abs(Math.round((state.angle * 180) / Math.PI))}°  ·  ω ${omega.toFixed(1)} rad/s`;
    context.font = "500 12px Roboto, Arial, sans-serif";
    const paddingX = 12;
    const textWidth = context.measureText(text).width;
    const chipWidth = textWidth + paddingX * 2;
    const chipHeight = 28;
    const left = width - chipWidth - 12;
    const top = 12;
    context.fillStyle = palette.chipBg;
    context.beginPath();
    context.roundRect(left, top, chipWidth, chipHeight, 14);
    context.fill();
    context.fillStyle = palette.textStrong;
    context.textAlign = "left";
    context.fillText(text, left + paddingX, top + 18);
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    context.clearRect(0, 0, width, height);
    const palette = colors();
    const pivotX = width / 2;
    const pivotY = 34;
    const scale = stageScale(height);
    const rodLength = Math.max(30, params.lengthMeters * scale);
    const bobX = pivotX + rodLength * Math.sin(state.angle);
    const bobY = pivotY + rodLength * Math.cos(state.angle);
    const bobRadius = 10 + Math.cbrt(params.massKg) * 5;

    drawBackdrop(width, height, pivotX, pivotY);

    context.strokeStyle = palette.arc;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(pivotX, pivotY, rodLength, Math.PI / 2 - 1.35, Math.PI / 2 + 1.35);
    context.stroke();

    if (running && !dragging) {
      trail.push({ x: bobX, y: bobY });
      if (trail.length > 26) trail.shift();
    } else {
      trail.length = 0;
    }
    trail.forEach((point, index) => {
      const alpha = ((index + 1) / trail.length) * 0.28;
      const radius = 1.5 + ((index + 1) / trail.length) * 2.5;
      context!.fillStyle = `rgba(${palette.trailColor},${alpha.toFixed(3)})`;
      context!.beginPath();
      context!.arc(point.x, point.y, radius, 0, Math.PI * 2);
      context!.fill();
    });

    drawProtractor(pivotX, pivotY);

    context.strokeStyle = palette.rod;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(pivotX, pivotY);
    context.lineTo(bobX, bobY);
    context.stroke();

    const midX = (pivotX + bobX) / 2;
    const midY = (pivotY + bobY) / 2;
    const normalX = Math.cos(state.angle);
    const normalY = -Math.sin(state.angle);
    context.font = "500 11px Roboto, Arial, sans-serif";
    context.fillStyle = palette.textSoft;
    context.textAlign = "center";
    context.fillText(
      `${params.lengthMeters.toFixed(2)} m`,
      midX + normalX * 26,
      midY + normalY * 26,
    );

    context.fillStyle = palette.pivot;
    context.beginPath();
    context.arc(pivotX, pivotY, 4.5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = palette.plumb;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(pivotX - 16, pivotY - 9);
    context.lineTo(pivotX + 16, pivotY - 9);
    context.stroke();

    context.save();
    context.shadowColor = palette.glow;
    context.shadowBlur = dragging ? 28 : 15;
    const gradient = context.createRadialGradient(
      bobX - bobRadius * 0.35,
      bobY - bobRadius * 0.35,
      bobRadius * 0.15,
      bobX,
      bobY,
      bobRadius,
    );
    gradient.addColorStop(0, palette.bobInner);
    gradient.addColorStop(1, palette.bobOuter);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(bobX, bobY, bobRadius, 0, Math.PI * 2);
    context.fill();
    context.restore();

    drawStatChip(width);
  }

  function syncGravityChips(): void {
    gravityChips.forEach((chip, index) => {
      const preset = GRAVITY_PRESETS[index];
      chip.classList.toggle("active", Math.abs((preset?.value ?? -1) - params.gravity) < 0.05);
    });
  }

  function frame(now: number): void {
    rafId = requestAnimationFrame(frame);
    const elapsed = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    if (running && !dragging && !document.hidden) {
      accumulator += elapsed;
      while (accumulator >= PHYSICS_DT) {
        stepPhysics(PHYSICS_DT);
        accumulator -= PHYSICS_DT;
      }
    }
    draw();
    periodEl.textContent = `T ≈ ${periodSeconds().toFixed(2)} s`;
  }

  function angleFromPointer(event: PointerEvent): number {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - 34;
    return Math.atan2(x, Math.max(1, y));
  }

  function applyParams(next: PendulumParams, resetMotion: boolean): void {
    params = next;
    lengthSlider.setValue(params.lengthMeters);
    massSlider.setValue(params.massKg);
    gravitySlider.setValue(params.gravity);
    dampingSlider.setValue(params.damping);
    syncGravityChips();
    if (resetMotion) resetSwing();
  }

  function setPlaying(next: boolean): void {
    running = next;
    playButton.innerHTML = `${running ? PAUSE_ICON : PLAY_ICON}${running ? "Pause" : "Play"}`;
  }

  return {
    id: "pendulum",
    title: "Pendulum lab",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = asPendulumParams(incoming);

      const stage = document.createElement("div");
      stage.className = "ll-stage";
      canvas = document.createElement("canvas");
      canvas.height = CANVAS_HEIGHT * devicePixelRatio;
      canvas.style.height = `${CANVAS_HEIGHT}px`;
      canvas.style.touchAction = "none";
      canvas.style.cursor = "grab";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", "Pendulum simulation, drag the bob to set the angle");
      stage.appendChild(canvas);

      canvas.addEventListener("pointerdown", (event) => {
        dragging = true;
        canvas.style.cursor = "grabbing";
        canvas.setPointerCapture(event.pointerId);
        state = { angle: angleFromPointer(event), velocity: 0 };
      });
      canvas.addEventListener("pointermove", (event) => {
        if (dragging) state = { angle: angleFromPointer(event), velocity: 0 };
      });
      const release = () => {
        dragging = false;
        canvas.style.cursor = "grab";
      };
      canvas.addEventListener("pointerup", release);
      canvas.addEventListener("pointercancel", release);

      periodEl = readout("T ≈ —");
      periodEl.classList.add("fw-hero");
      periodEl.setAttribute("aria-label", "Current period of the pendulum");
      playButton = actionButton("Pause", () => setPlaying(!running));
      playButton.classList.add("primary");
      const resetButton = actionButton("Reset", () => {
        resetSwing();
        setPlaying(true);
      });
      resetButton.innerHTML = `${RESET_ICON}Reset`;

      lengthSlider = sliderField(
        "Length",
        0.1,
        5,
        0.05,
        params.lengthMeters,
        (v) => `${v.toFixed(2)} m`,
        (v) => {
          params = { ...params, lengthMeters: v };
        },
      );
      massSlider = sliderField(
        "Mass",
        0.1,
        10,
        0.1,
        params.massKg,
        (v) => `${v.toFixed(1)} kg`,
        (v) => {
          params = { ...params, massKg: v };
        },
      );
      gravitySlider = sliderField(
        "Gravity",
        1,
        25,
        0.1,
        params.gravity,
        (v) => `${v.toFixed(1)} m/s²`,
        (v) => {
          params = { ...params, gravity: v };
          syncGravityChips();
        },
      );
      dampingSlider = sliderField(
        "Damping",
        0,
        1,
        0.01,
        params.damping,
        (v) => v.toFixed(2),
        (v) => {
          params = { ...params, damping: v };
        },
      );

      const chipsRow = document.createElement("div");
      chipsRow.className = "fw-chips";
      const chipsLabel = document.createElement("span");
      chipsLabel.className = "fw-chips-label";
      chipsLabel.textContent = "Gravity of";
      chipsRow.appendChild(chipsLabel);
      for (const preset of GRAVITY_PRESETS) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "fw-chip";
        chip.textContent = preset.label;
        chip.setAttribute("aria-label", `Set gravity to ${preset.label}, ${preset.value} meters per second squared`);
        chip.addEventListener("click", () => {
          params = { ...params, gravity: preset.value };
          gravitySlider.setValue(preset.value);
          syncGravityChips();
        });
        gravityChips.push(chip);
        chipsRow.appendChild(chip);
      }

      container.append(
        stage,
        controlsRow(lengthSlider.root, massSlider.root, gravitySlider.root, dampingSlider.root),
        chipsRow,
        controlsRow(playButton, resetButton, periodEl),
      );

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      setPlaying(true);
      syncGravityChips();
      resetSwing();
      lastFrame = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    update(incoming) {
      applyParams(asPendulumParams(incoming), true);
    },
    setTheme(nextTheme) {
      theme = nextTheme;
    },
    destroy() {
      cancelAnimationFrame(rafId);
      context = null;
    },
  };
}
