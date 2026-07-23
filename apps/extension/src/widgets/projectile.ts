import type { ProjectileParams, Theme, WidgetParams } from "../shared/spec.js";
import {
  createStage,
  iconButton,
  parameterCard,
  parameterGrid,
  type ParameterCard,
} from "./lab/components.js";
import type { WidgetModule } from "./types.js";

const CANVAS_HEIGHT = 340;
const LAUNCH_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
const RESET_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>`;
const SLOW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 8.6l-1.2 1.8a8 8 0 0 1-.2 7.6H5.1A8 8 0 0 1 15.6 6.9l1.8-1.2A10 10 0 0 0 3.3 19a2 2 0 0 0 1.7 1h13.9a2 2 0 0 0 1.7-1 10 10 0 0 0-.2-10.4zm-9.8 6.8a2 2 0 0 0 2.8 0l5.7-8.5-8.5 5.7a2 2 0 0 0 0 2.8z"/></svg>`;

interface Ghost {
  speed: number;
  angleDeg: number;
  gravity: number;
}

function defaultParams(): ProjectileParams {
  return { speed: 25, angleDeg: 45, gravity: 9.8 };
}

function asProjectileParams(params: WidgetParams): ProjectileParams {
  const merged = { ...defaultParams(), ...(params as Partial<ProjectileParams>) };
  return {
    speed: Math.min(100, Math.max(5, merged.speed)),
    angleDeg: Math.min(80, Math.max(10, merged.angleDeg)),
    gravity: Math.min(25, Math.max(1, merged.gravity)),
  };
}

export function createProjectileWidget(): WidgetModule {
  let params = defaultParams();
  let theme: Theme = "dark";
  let time = 0;
  let flying = false;
  let slowMotion = false;
  let rafId = 0;
  let lastFrame = 0;
  const ghosts: Ghost[] = [];

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  let rangeEl: HTMLElement;
  let heightChip: { setValue(text: string): void };
  let timeChip: { setValue(text: string): void };
  let slowButton: HTMLButtonElement;
  let speedCard: ParameterCard;
  let angleCard: ParameterCard;
  let gravityCard: ParameterCard;

  function radians(): number {
    return (params.angleDeg * Math.PI) / 180;
  }

  function range(p: Ghost = params): number {
    const a = (p.angleDeg * Math.PI) / 180;
    return (p.speed * p.speed * Math.sin(2 * a)) / p.gravity;
  }

  function peakHeight(p: Ghost = params): number {
    const a = (p.angleDeg * Math.PI) / 180;
    return (p.speed * Math.sin(a)) ** 2 / (2 * p.gravity);
  }

  function flightTime(p: Ghost = params): number {
    return (2 * p.speed * Math.sin((p.angleDeg * Math.PI) / 180)) / p.gravity;
  }

  function colors() {
    return theme === "dark"
      ? {
          grid: "rgba(255,255,255,0.055)",
          ground: "rgba(255,255,255,0.22)",
          path: "#3ea6ff",
          ghost: "rgba(62,166,255,0.22)",
          ball: "#7cc4ff",
          ballEdge: "#1e88e5",
          arrow: "#fbbf24",
          protractor: "rgba(167,139,250,0.85)",
          soft: "rgba(255,255,255,0.45)",
          ambient: "rgba(62,120,255,0.07)",
          glow: "rgba(62,166,255,0.55)",
        }
      : {
          grid: "rgba(0,0,0,0.05)",
          ground: "rgba(0,0,0,0.28)",
          path: "#065fd4",
          ghost: "rgba(6,95,212,0.18)",
          ball: "#4a9bff",
          ballEdge: "#0b57c9",
          arrow: "#b45309",
          protractor: "rgba(124,58,237,0.85)",
          soft: "rgba(15,15,15,0.45)",
          ambient: "rgba(26,115,232,0.06)",
          glow: "rgba(6,95,212,0.35)",
        };
  }

  function worldScale(width: number): number {
    const maxRange = Math.max(range(), ...ghosts.map((ghost) => range(ghost)), 10);
    const maxHeight = Math.max(peakHeight(), ...ghosts.map((ghost) => peakHeight(ghost)), 5);
    return Math.min((width - 96) / maxRange, (CANVAS_HEIGHT - 110) / maxHeight);
  }

  function drawPath(p: Ghost, scale: number, originX: number, originY: number, stroke: string, dashed: boolean): void {
    if (!context) return;
    context.strokeStyle = stroke;
    context.lineWidth = dashed ? 1.5 : 2;
    if (dashed) context.setLineDash([4, 6]);
    context.beginPath();
    const total = flightTime(p);
    const a = (p.angleDeg * Math.PI) / 180;
    for (let step = 0; step <= 60; step += 1) {
      const t = (step / 60) * total;
      const x = originX + p.speed * Math.cos(a) * t * scale;
      const y = originY - (p.speed * Math.sin(a) * t - 0.5 * p.gravity * t * t) * scale;
      if (step === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    context.setLineDash([]);
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    context.clearRect(0, 0, width, height);
    const palette = colors();
    const originX = 48;
    const originY = height - 48;
    const scale = worldScale(width);

    const ambient = context.createRadialGradient(width * 0.35, height * 0.5, 20, width * 0.35, height * 0.5, width * 0.6);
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
    context.moveTo(16, originY);
    context.lineTo(width - 16, originY);
    context.stroke();
    context.lineWidth = 1;
    context.fillStyle = palette.soft;
    context.font = "500 10px Roboto, Arial, sans-serif";
    context.textAlign = "center";
    const tickMeters = Math.max(5, Math.round(range() / 4 / 5) * 5);
    for (let meters = tickMeters; meters * scale < width - 70; meters += tickMeters) {
      const x = originX + meters * scale;
      context.strokeStyle = palette.soft;
      context.beginPath();
      context.moveTo(x, originY - 3);
      context.lineTo(x, originY + 3);
      context.stroke();
      context.fillText(`${meters} m`, x, originY + 16);
    }

    for (const ghost of ghosts) {
      drawPath(ghost, scale, originX, originY, palette.ghost, false);
    }
    drawPath(params, scale, originX, originY, palette.path, true);

    context.strokeStyle = palette.protractor;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(originX, originY, 26, -radians(), 0);
    context.stroke();
    context.lineWidth = 1;
    context.fillStyle = palette.soft;
    context.textAlign = "left";
    context.fillText(`${Math.round(params.angleDeg)}°`, originX + 30, originY - 8);

    const total = flightTime();
    const t = Math.min(time, total);
    const x = originX + params.speed * Math.cos(radians()) * t * scale;
    const y = originY - (params.speed * Math.sin(radians()) * t - 0.5 * params.gravity * t * t) * scale;

    if (flying) {
      const vx = params.speed * Math.cos(radians());
      const vy = params.speed * Math.sin(radians()) - params.gravity * t;
      const arrowScale = 1.6;
      context.strokeStyle = palette.arrow;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + vx * arrowScale, y - vy * arrowScale);
      context.stroke();
      context.lineWidth = 1;
    }

    context.save();
    context.shadowColor = palette.glow;
    context.shadowBlur = 14;
    const gradient = context.createRadialGradient(x - 3, y - 3, 1, x, y, 9);
    gradient.addColorStop(0, palette.ball);
    gradient.addColorStop(1, palette.ballEdge);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, 9, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function frame(now: number): void {
    rafId = requestAnimationFrame(frame);
    const elapsed = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    if (flying && !document.hidden) {
      time += elapsed * (slowMotion ? 0.25 : 1) * 1.4;
      if (time >= flightTime()) {
        time = flightTime();
        flying = false;
      }
    }
    draw();
    rangeEl.textContent = `R ≈ ${range().toFixed(1)} m`;
    heightChip.setValue(`${peakHeight().toFixed(1)} m`);
    timeChip.setValue(`${flightTime().toFixed(2)} s`);
  }

  function launch(): void {
    if (time > 0 && time >= flightTime()) {
      ghosts.push({ ...params });
      if (ghosts.length > 4) ghosts.shift();
    }
    time = 0;
    flying = true;
  }

  function applyParams(next: ProjectileParams): void {
    params = next;
    speedCard.setValue(params.speed);
    angleCard.setValue(params.angleDeg);
    gravityCard.setValue(params.gravity);
    time = 0;
    flying = false;
  }

  return {
    id: "projectile",
    title: "Projectile motion",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = asProjectileParams(incoming);

      const { stage, canvas: stageCanvas, hud } = createStage(
        CANVAS_HEIGHT,
        "Projectile trajectory with launch angle and speed",
      );
      canvas = stageCanvas;

      const leftCluster = hud.addChipCluster("top-left");
      heightChip = hud.addChip(leftCluster, "Peak");
      timeChip = hud.addChip(leftCluster, "Flight");

      const rightCluster = hud.addChipCluster("top-right");
      const rangeChip = hud.addChip(rightCluster, "Range");
      rangeEl = rangeChip.root.querySelector(".fw-hud-value") as HTMLElement;
      rangeEl.classList.add("ll-readout", "fw-hero");
      rangeEl.setAttribute("role", "status");
      rangeEl.setAttribute("aria-live", "polite");

      const toolbar = hud.addToolbar();
      const launchButton = iconButton("Launch projectile", LAUNCH_ICON, launch);
      launchButton.classList.add("on");
      slowButton = iconButton("Slow motion", SLOW_ICON, () => {
        slowMotion = !slowMotion;
        slowButton.classList.toggle("on", slowMotion);
      });
      const clearButton = iconButton("Clear traces", RESET_ICON, () => {
        ghosts.length = 0;
        time = 0;
        flying = false;
      });
      toolbar.append(launchButton, slowButton, clearButton);

      speedCard = parameterCard(
        "Speed",
        5,
        100,
        1,
        params.speed,
        (v) => `${Math.round(v)} m/s`,
        (v) => {
          params = { ...params, speed: v };
        },
      );
      angleCard = parameterCard(
        "Angle",
        10,
        80,
        1,
        params.angleDeg,
        (v) => `${Math.round(v)}°`,
        (v) => {
          params = { ...params, angleDeg: v };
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

      container.append(stage, parameterGrid(speedCard.root, angleCard.root, gravityCard.root));

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      lastFrame = performance.now();
      rafId = requestAnimationFrame(frame);
      launch();
    },
    update(incoming) {
      applyParams(asProjectileParams(incoming));
      launch();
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
