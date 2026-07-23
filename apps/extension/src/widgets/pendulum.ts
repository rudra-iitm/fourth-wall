import type { PendulumParams, Theme, WidgetParams } from "../shared/spec.js";
import { actionButton, controlsRow, readout, sliderField, type SliderField } from "./controls.js";
import type { WidgetModule } from "./types.js";

const CANVAS_HEIGHT = 250;
const PHYSICS_DT = 1 / 240;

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
    return (
      -(params.gravity / params.lengthMeters) * Math.sin(angle) - params.damping * velocity
    );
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
          trace: "rgba(62,166,255,0.22)",
          trailColor: "62,166,255",
          tick: "rgba(255,255,255,0.10)",
          glow: "rgba(62,166,255,0.55)",
        }
      : {
          rod: "#6f6f6f",
          bobInner: "#4a9bff",
          bobOuter: "#0b57c9",
          pivot: "#565656",
          trace: "rgba(6,95,212,0.18)",
          trailColor: "6,95,212",
          tick: "rgba(0,0,0,0.07)",
          glow: "rgba(6,95,212,0.35)",
        };
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    context.clearRect(0, 0, width, height);
    const palette = colors();
    const pivotX = width / 2;
    const pivotY = 28;
    const scale = (height - 76) / 5;
    const rodLength = Math.max(24, params.lengthMeters * scale);
    const bobX = pivotX + rodLength * Math.sin(state.angle);
    const bobY = pivotY + rodLength * Math.cos(state.angle);
    const bobRadius = 9 + Math.cbrt(params.massKg) * 5;

    context.strokeStyle = palette.tick;
    context.lineWidth = 1;
    for (let meters = 1; meters <= 5; meters += 1) {
      const radius = meters * scale;
      if (radius > height - 40) break;
      context.beginPath();
      context.arc(pivotX, pivotY, radius, Math.PI / 2 - 0.22, Math.PI / 2 + 0.22);
      context.stroke();
    }

    context.strokeStyle = palette.trace;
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

    context.strokeStyle = palette.rod;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(pivotX, pivotY);
    context.lineTo(bobX, bobY);
    context.stroke();

    context.fillStyle = palette.pivot;
    context.beginPath();
    context.arc(pivotX, pivotY, 4.5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = palette.tick;
    context.beginPath();
    context.moveTo(pivotX - 14, pivotY - 8);
    context.lineTo(pivotX + 14, pivotY - 8);
    context.stroke();

    context.save();
    context.shadowColor = palette.glow;
    context.shadowBlur = dragging ? 26 : 14;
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
    const y = event.clientY - rect.top - 28;
    return Math.atan2(x, Math.max(1, y));
  }

  function applyParams(next: PendulumParams, resetMotion: boolean): void {
    params = next;
    lengthSlider.setValue(params.lengthMeters);
    massSlider.setValue(params.massKg);
    gravitySlider.setValue(params.gravity);
    dampingSlider.setValue(params.damping);
    if (resetMotion) resetSwing();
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
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", "Pendulum simulation, drag the bob to set the angle");
      stage.appendChild(canvas);

      canvas.style.cursor = "grab";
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
      playButton = actionButton("Pause", () => {
        running = !running;
        playButton.textContent = running ? "Pause" : "Play";
      });
      const resetButton = actionButton("Reset", () => {
        resetSwing();
      });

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

      container.append(
        stage,
        controlsRow(lengthSlider.root, massSlider.root, gravitySlider.root, dampingSlider.root),
        controlsRow(playButton, resetButton, periodEl),
      );

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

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
