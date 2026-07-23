import type { PulleyParams, Theme, WidgetParams } from "../shared/spec.js";
import {
  createStage,
  iconButton,
  parameterCard,
  parameterGrid,
  type ParameterCard,
} from "./lab/components.js";
import type { WidgetModule } from "./types.js";

const CANVAS_HEIGHT = 340;
const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
const RESET_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>`;
const SLOW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 8.6l-1.2 1.8a8 8 0 0 1-.2 7.6H5.1A8 8 0 0 1 15.6 6.9l1.8-1.2A10 10 0 0 0 3.3 19a2 2 0 0 0 1.7 1h13.9a2 2 0 0 0 1.7-1 10 10 0 0 0-.2-10.4zm-9.8 6.8a2 2 0 0 0 2.8 0l5.7-8.5-8.5 5.7a2 2 0 0 0 0 2.8z"/></svg>`;

function defaultParams(): PulleyParams {
  return { massLeftKg: 2, massRightKg: 4, gravity: 9.8 };
}

function asPulleyParams(params: WidgetParams): PulleyParams {
  const merged = { ...defaultParams(), ...(params as Partial<PulleyParams>) };
  return {
    massLeftKg: Math.min(10, Math.max(0.1, merged.massLeftKg)),
    massRightKg: Math.min(10, Math.max(0.1, merged.massRightKg)),
    gravity: Math.min(25, Math.max(1, merged.gravity)),
  };
}

export function createPulleyWidget(): WidgetModule {
  let params = defaultParams();
  let theme: Theme = "dark";
  let displacement = 0;
  let velocity = 0;
  let running = true;
  let slowMotion = false;
  let rafId = 0;
  let lastFrame = 0;

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  let accelEl: HTMLElement;
  let tensionChip: { setValue(text: string): void };
  let velocityChip: { setValue(text: string): void };
  let playButton: HTMLButtonElement;
  let slowButton: HTMLButtonElement;
  let leftCard: ParameterCard;
  let rightCard: ParameterCard;
  let gravityCard: ParameterCard;

  function acceleration(): number {
    const { massLeftKg, massRightKg, gravity } = params;
    return ((massRightKg - massLeftKg) * gravity) / (massLeftKg + massRightKg);
  }

  function tension(): number {
    return params.massLeftKg * (params.gravity + acceleration());
  }

  function colors() {
    return theme === "dark"
      ? {
          wheel: "#9a9a9a",
          spoke: "#6a6a6a",
          rope: "#c0c0c0",
          left: "#3ea6ff",
          right: "#ff6d3f",
          grid: "rgba(255,255,255,0.055)",
          ground: "rgba(255,255,255,0.22)",
          text: "rgba(255,255,255,0.85)",
          soft: "rgba(255,255,255,0.45)",
          ambient: "rgba(62,120,255,0.07)",
        }
      : {
          wheel: "#707070",
          spoke: "#9a9a9a",
          rope: "#555555",
          left: "#065fd4",
          right: "#d64508",
          grid: "rgba(0,0,0,0.05)",
          ground: "rgba(0,0,0,0.28)",
          text: "rgba(15,15,15,0.85)",
          soft: "rgba(15,15,15,0.45)",
          ambient: "rgba(26,115,232,0.06)",
        };
  }

  function reset(): void {
    displacement = 0;
    velocity = 0;
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    context.clearRect(0, 0, width, height);
    const palette = colors();
    const centerX = width / 2;
    const wheelY = 64;
    const wheelRadius = 40;
    const groundY = height - 76;

    const ambient = context.createRadialGradient(centerX, height * 0.45, 20, centerX, height * 0.45, width * 0.5);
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

    context.strokeStyle = palette.ground;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(24, groundY);
    context.lineTo(width - 24, groundY);
    context.stroke();
    context.lineWidth = 1;
    context.strokeStyle = palette.grid;
    for (let x = 30; x < width - 24; x += 14) {
      context.beginPath();
      context.moveTo(x, groundY);
      context.lineTo(x - 7, groundY + 8);
      context.stroke();
    }

    const leftX = centerX - wheelRadius;
    const rightX = centerX + wheelRadius;
    const baseDrop = 120;
    const leftY = wheelY + baseDrop - displacement;
    const rightY = wheelY + baseDrop + displacement;
    const leftSize = 22 + Math.cbrt(params.massLeftKg) * 12;
    const rightSize = 22 + Math.cbrt(params.massRightKg) * 12;

    context.strokeStyle = palette.rope;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(leftX, wheelY);
    context.lineTo(leftX, Math.min(leftY, groundY - leftSize));
    context.moveTo(rightX, wheelY);
    context.lineTo(rightX, Math.min(rightY, groundY - rightSize));
    context.stroke();
    context.beginPath();
    context.arc(centerX, wheelY, wheelRadius, Math.PI, 0);
    context.stroke();

    context.fillStyle = palette.wheel;
    context.beginPath();
    context.arc(centerX, wheelY, wheelRadius - 6, 0, Math.PI * 2);
    context.fill();
    const spin = displacement / (wheelRadius - 6);
    context.strokeStyle = palette.spoke;
    context.lineWidth = 2;
    for (let index = 0; index < 3; index += 1) {
      const angle = spin + (index * Math.PI) / 3;
      context.beginPath();
      context.moveTo(
        centerX - Math.cos(angle) * (wheelRadius - 10),
        wheelY - Math.sin(angle) * (wheelRadius - 10),
      );
      context.lineTo(
        centerX + Math.cos(angle) * (wheelRadius - 10),
        wheelY + Math.sin(angle) * (wheelRadius - 10),
      );
      context.stroke();
    }
    context.fillStyle = palette.soft;
    context.beginPath();
    context.arc(centerX, wheelY, 4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = palette.ground;
    context.beginPath();
    context.moveTo(centerX, 8);
    context.lineTo(centerX, wheelY - wheelRadius + 4);
    context.stroke();

    const drawMass = (x: number, y: number, size: number, color: string, label: string) => {
      const clampedY = Math.min(y, groundY - size);
      context!.save();
      context!.shadowColor = color;
      context!.shadowBlur = 12;
      context!.fillStyle = color;
      context!.beginPath();
      context!.roundRect(x - size / 2, clampedY, size, size, 8);
      context!.fill();
      context!.restore();
      context!.fillStyle = "#ffffff";
      context!.font = "500 12px Roboto, Arial, sans-serif";
      context!.textAlign = "center";
      context!.fillText(label, x, clampedY + size / 2 + 4);
    };
    drawMass(leftX, leftY, leftSize, palette.left, `${params.massLeftKg.toFixed(1)} kg`);
    drawMass(rightX, rightY, rightSize, palette.right, `${params.massRightKg.toFixed(1)} kg`);
  }

  function atLimit(): boolean {
    const groundY = CANVAS_HEIGHT - 76;
    const wheelY = 64;
    const baseDrop = 120;
    const heavierDown = Math.max(
      wheelY + baseDrop + Math.abs(displacement),
      wheelY + baseDrop + Math.abs(displacement),
    );
    return heavierDown >= groundY - 20 || Math.abs(displacement) >= baseDrop - 30;
  }

  function frame(now: number): void {
    rafId = requestAnimationFrame(frame);
    const elapsed = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    if (running && !document.hidden) {
      const timeScale = slowMotion ? 0.25 : 1;
      const pixelsPerMeter = 26;
      velocity += acceleration() * elapsed * timeScale;
      displacement += velocity * elapsed * timeScale * pixelsPerMeter;
      if (atLimit()) {
        displacement = Math.sign(displacement) * Math.min(Math.abs(displacement), 90);
        velocity = 0;
        running = false;
        syncPlayButton();
      }
    }
    draw();
    accelEl.textContent = `a ≈ ${acceleration().toFixed(2)} m/s²`;
    tensionChip.setValue(`${tension().toFixed(1)} N`);
    velocityChip.setValue(`${Math.abs(velocity).toFixed(2)} m/s`);
  }

  function syncPlayButton(): void {
    playButton.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
    playButton.setAttribute("aria-label", running ? "Pause simulation" : "Play simulation");
    playButton.title = running ? "Pause" : "Play";
  }

  function applyParams(next: PulleyParams): void {
    params = next;
    leftCard.setValue(params.massLeftKg);
    rightCard.setValue(params.massRightKg);
    gravityCard.setValue(params.gravity);
    reset();
    running = true;
    syncPlayButton();
  }

  return {
    id: "pulley",
    title: "Atwood machine",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = asPulleyParams(incoming);

      const { stage, canvas: stageCanvas, hud } = createStage(
        CANVAS_HEIGHT,
        "Atwood machine with two masses over a pulley",
      );
      canvas = stageCanvas;

      const leftCluster = hud.addChipCluster("top-left");
      tensionChip = hud.addChip(leftCluster, "Tension");
      velocityChip = hud.addChip(leftCluster, "Speed");

      const rightCluster = hud.addChipCluster("top-right");
      const accelChip = hud.addChip(rightCluster, "Accel");
      accelEl = accelChip.root.querySelector(".fw-hud-value") as HTMLElement;
      accelEl.classList.add("ll-readout", "fw-hero");
      accelEl.setAttribute("role", "status");
      accelEl.setAttribute("aria-live", "polite");

      const toolbar = hud.addToolbar();
      playButton = iconButton("Pause simulation", PAUSE_ICON, () => {
        running = !running;
        if (running && atLimit()) reset();
        syncPlayButton();
      });
      slowButton = iconButton("Slow motion", SLOW_ICON, () => {
        slowMotion = !slowMotion;
        slowButton.classList.toggle("on", slowMotion);
      });
      const resetButton = iconButton("Reset masses", RESET_ICON, () => {
        reset();
        running = true;
        syncPlayButton();
      });
      toolbar.append(playButton, slowButton, resetButton);

      leftCard = parameterCard(
        "Left mass",
        0.1,
        10,
        0.1,
        params.massLeftKg,
        (v) => `${v.toFixed(1)} kg`,
        (v) => {
          params = { ...params, massLeftKg: v };
          reset();
        },
      );
      rightCard = parameterCard(
        "Right mass",
        0.1,
        10,
        0.1,
        params.massRightKg,
        (v) => `${v.toFixed(1)} kg`,
        (v) => {
          params = { ...params, massRightKg: v };
          reset();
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
        },
      );

      container.append(stage, parameterGrid(leftCard.root, rightCard.root, gravityCard.root));

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      reset();
      syncPlayButton();
      lastFrame = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    update(incoming) {
      applyParams(asPulleyParams(incoming));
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
