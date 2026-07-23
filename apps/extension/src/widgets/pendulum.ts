import type { PendulumParams, Theme, WidgetParams } from "../shared/spec.js";
import { AnimatedValue } from "./lab/animated.js";
import {
  collapsibleSection,
  createStage,
  energyBar,
  iconButton,
  parameterCard,
  parameterGrid,
  segmentedControl,
  statsPanel,
  type ParameterCard,
  type SegmentedControl,
} from "./lab/components.js";
import type { WidgetModule } from "./types.js";

const CANVAS_HEIGHT = 380;
const PHYSICS_DT = 1 / 240;

const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
const RESET_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>`;
const SLOW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 8.6l-1.2 1.8a8 8 0 0 1-.2 7.6H5.1A8 8 0 0 1 15.6 6.9l1.8-1.2A10 10 0 0 0 3.3 19a2 2 0 0 0 1.7 1h13.9a2 2 0 0 0 1.7-1 10 10 0 0 0-.2-10.4zm-9.8 6.8a2 2 0 0 0 2.8 0l5.7-8.5-8.5 5.7a2 2 0 0 0 0 2.8z"/></svg>`;

const GRAVITY_PRESETS = [
  { label: "Moon", value: "1.6" },
  { label: "Earth", value: "9.8" },
  { label: "Jupiter", value: "24.8" },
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
  let slowMotion = false;
  let dragging = false;
  let rafId = 0;
  let lastFrame = 0;
  let accumulator = 0;

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  let periodValueEl: HTMLElement;
  let playButton: HTMLButtonElement;
  let slowButton: HTMLButtonElement;
  let lengthCard: ParameterCard;
  let massCard: ParameterCard;
  let gravityCard: ParameterCard;
  let dampingCard: ParameterCard;
  let angleCard: ParameterCard;
  let gravitySegment: SegmentedControl;

  const angleChipValue = new AnimatedValue(0, 0.35);
  const omegaChipValue = new AnimatedValue(0, 0.35);
  let angleChip: { setValue(text: string): void };
  let omegaChip: { setValue(text: string): void };

  const physics = statsPanel([
    { key: "angle", label: "Angle", format: (v) => `${v.toFixed(1)}°` },
    { key: "omega", label: "Ang. velocity", format: (v) => `${v.toFixed(2)} rad/s` },
    { key: "period", label: "Period", format: (v) => `${v.toFixed(2)} s` },
    { key: "frequency", label: "Frequency", format: (v) => `${v.toFixed(2)} Hz` },
    { key: "potential", label: "Potential", format: (v) => `${v.toFixed(2)} J` },
    { key: "kinetic", label: "Kinetic", format: (v) => `${v.toFixed(2)} J` },
    { key: "total", label: "Total energy", format: (v) => `${v.toFixed(2)} J` },
  ]);
  const energy = energyBar();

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

  function potentialEnergy(): number {
    return params.massKg * params.gravity * params.lengthMeters * (1 - Math.cos(state.angle));
  }

  function kineticEnergy(): number {
    const speed = params.lengthMeters * state.velocity;
    return 0.5 * params.massKg * speed * speed;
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
          textSoft: "rgba(255,255,255,0.45)",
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
          textSoft: "rgba(15,15,15,0.45)",
          protractor: "rgba(124,58,237,0.85)",
        };
  }

  function stageScale(height: number): number {
    return (height - 140) / Math.max(1.55, params.lengthMeters * 1.12);
  }

  function drawBackdrop(width: number, height: number, pivotX: number, pivotY: number): void {
    if (!context) return;
    const palette = colors();
    const ambient = context.createRadialGradient(
      pivotX,
      height * 0.5,
      20,
      pivotX,
      height * 0.5,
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
    context.lineTo(pivotX, height - 30);
    context.stroke();
    context.setLineDash([]);
  }

  function drawProtractor(pivotX: number, pivotY: number): void {
    if (!context) return;
    const palette = colors();
    const radius = 44;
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
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    context.clearRect(0, 0, width, height);
    const palette = colors();
    const pivotX = width / 2;
    const pivotY = 44;
    const scale = stageScale(height);
    const rodLength = Math.max(30, params.lengthMeters * scale);
    const bobX = pivotX + rodLength * Math.sin(state.angle);
    const bobY = pivotY + rodLength * Math.cos(state.angle);
    const bobRadius = 11 + Math.cbrt(params.massKg) * 5;

    drawBackdrop(width, height, pivotX, pivotY);

    context.strokeStyle = palette.arc;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(pivotX, pivotY, rodLength, Math.PI / 2 - 1.35, Math.PI / 2 + 1.35);
    context.stroke();

    if (running && !dragging) {
      trail.push({ x: bobX, y: bobY });
      if (trail.length > 26) trail.shift();
    } else if (!dragging) {
      trail.length = 0;
    }
    const trailBoost = dragging ? 0.5 : 0.28;
    trail.forEach((point, index) => {
      const alpha = ((index + 1) / trail.length) * trailBoost;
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
    context.font = "500 11px Roboto, Arial, sans-serif";
    context.fillStyle = palette.textSoft;
    context.textAlign = "center";
    context.fillText(
      `${params.lengthMeters.toFixed(2)} m`,
      midX + Math.cos(state.angle) * 26,
      midY - Math.sin(state.angle) * 26,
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
    context.shadowBlur = dragging ? 30 : 15;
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

  function updateReadouts(): void {
    const degrees = (state.angle * 180) / Math.PI;
    const period = periodSeconds();
    const potential = potentialEnergy();
    const kinetic = kineticEnergy();
    angleChipValue.set(Math.abs(degrees));
    omegaChipValue.set(Math.abs(state.velocity));
    angleChip.setValue(`${angleChipValue.tick().toFixed(0)}°`);
    omegaChip.setValue(`${omegaChipValue.tick().toFixed(1)} rad/s`);
    periodValueEl.textContent = `T ≈ ${period.toFixed(2)} s`;
    physics.set("angle", degrees);
    physics.set("omega", state.velocity);
    physics.set("period", period);
    physics.set("frequency", 1 / period);
    physics.set("potential", potential);
    physics.set("kinetic", kinetic);
    physics.set("total", potential + kinetic);
    physics.tick();
    energy.set(potential, kinetic);
  }

  function frame(now: number): void {
    rafId = requestAnimationFrame(frame);
    const elapsed = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    if (running && !dragging && !document.hidden) {
      accumulator += elapsed * (slowMotion ? 0.25 : 1);
      while (accumulator >= PHYSICS_DT) {
        stepPhysics(PHYSICS_DT);
        accumulator -= PHYSICS_DT;
      }
    }
    draw();
    updateReadouts();
  }

  function angleFromPointer(event: PointerEvent): number {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - 44;
    return Math.atan2(x, Math.max(1, y));
  }

  function syncGravityControls(): void {
    gravitySegment.setValue(
      GRAVITY_PRESETS.find((preset) => Math.abs(Number(preset.value) - params.gravity) < 0.05)
        ?.value ?? "custom",
    );
  }

  function applyParams(next: PendulumParams, resetMotion: boolean): void {
    params = next;
    lengthCard.setValue(params.lengthMeters);
    massCard.setValue(params.massKg);
    gravityCard.setValue(params.gravity);
    dampingCard.setValue(params.damping);
    angleCard.setValue(params.initialAngleDeg);
    syncGravityControls();
    if (resetMotion) resetSwing();
  }

  function setPlaying(next: boolean): void {
    running = next;
    playButton.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
    playButton.setAttribute("aria-label", running ? "Pause simulation" : "Play simulation");
    playButton.title = running ? "Pause" : "Play";
  }

  return {
    id: "pendulum",
    title: "Pendulum lab",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = asPendulumParams(incoming);

      const { stage, canvas: stageCanvas, hud } = createStage(
        CANVAS_HEIGHT,
        "Pendulum simulation, drag the bob to set the angle",
      );
      canvas = stageCanvas;
      canvas.style.touchAction = "none";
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

      const leftCluster = hud.addChipCluster("top-left");
      angleChip = hud.addChip(leftCluster, "θ");
      omegaChip = hud.addChip(leftCluster, "ω");

      const rightCluster = hud.addChipCluster("top-right");
      const periodChip = hud.addChip(rightCluster, "Period");
      periodValueEl = periodChip.root.querySelector(".fw-hud-value") as HTMLElement;
      periodValueEl.classList.add("ll-readout", "fw-hero");
      periodValueEl.setAttribute("role", "status");
      periodValueEl.setAttribute("aria-live", "polite");

      const toolbar = hud.addToolbar();
      playButton = iconButton("Pause simulation", PAUSE_ICON, () => setPlaying(!running));
      slowButton = iconButton("Slow motion", SLOW_ICON, () => {
        slowMotion = !slowMotion;
        slowButton.classList.toggle("on", slowMotion);
      });
      const resetButton = iconButton("Reset swing", RESET_ICON, () => {
        resetSwing();
        setPlaying(true);
      });
      toolbar.append(playButton, slowButton, resetButton);

      lengthCard = parameterCard(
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
      massCard = parameterCard(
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
      gravityCard = parameterCard(
        "Gravity",
        1,
        25,
        0.1,
        params.gravity,
        (v) => `${v.toFixed(1)} m/s²`,
        (v) => {
          params = { ...params, gravity: v };
          syncGravityControls();
        },
      );
      dampingCard = parameterCard(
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
      gravitySegment = segmentedControl("Gravity preset", GRAVITY_PRESETS, "9.8", (value) => {
        params = { ...params, gravity: Number(value) };
        gravityCard.setValue(params.gravity);
      });

      angleCard = parameterCard(
        "Start angle",
        5,
        75,
        1,
        params.initialAngleDeg,
        (v) => `${Math.round(v)}°`,
        (v) => {
          params = { ...params, initialAngleDeg: Math.round(v) };
          resetSwing();
        },
      );

      const advanced = document.createElement("div");
      advanced.append(parameterGrid(angleCard.root), physics.root, energy.root);
      physics.root.style.marginTop = "10px";

      container.append(
        stage,
        parameterGrid(
          lengthCard.root,
          massCard.root,
          gravityCard.root,
          dampingCard.root,
          gravitySegment.root,
        ),
        collapsibleSection("Live physics", advanced, false),
      );

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      setPlaying(true);
      syncGravityControls();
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
