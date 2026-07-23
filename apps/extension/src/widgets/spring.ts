import type { SpringParams, Theme, WidgetParams } from "../shared/spec.js";
import {
  createStage,
  iconButton,
  parameterCard,
  parameterGrid,
  type ParameterCard,
} from "./lab/components.js";
import type { WidgetModule } from "./types.js";

const CANVAS_HEIGHT = 260;
const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
const RESET_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>`;
const SLOW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 8.6l-1.2 1.8a8 8 0 0 1-.2 7.6H5.1A8 8 0 0 1 15.6 6.9l1.8-1.2A10 10 0 0 0 3.3 19a2 2 0 0 0 1.7 1h13.9a2 2 0 0 0 1.7-1 10 10 0 0 0-.2-10.4zm-9.8 6.8a2 2 0 0 0 2.8 0l5.7-8.5-8.5 5.7a2 2 0 0 0 0 2.8z"/></svg>`;

function defaultParams(): SpringParams {
  return { springConstant: 20, massKg: 1, damping: 0.05, amplitude: 1 };
}

function asSpringParams(params: WidgetParams): SpringParams {
  const merged = { ...defaultParams(), ...(params as Partial<SpringParams>) };
  return {
    springConstant: Math.min(100, Math.max(1, merged.springConstant)),
    massKg: Math.min(10, Math.max(0.1, merged.massKg)),
    damping: Math.min(1, Math.max(0, merged.damping)),
    amplitude: Math.min(2, Math.max(0.2, merged.amplitude)),
  };
}

export function createSpringWidget(): WidgetModule {
  let params = defaultParams();
  let theme: Theme = "dark";
  let position = 1;
  let velocity = 0;
  let running = true;
  let slowMotion = false;
  let dragging = false;
  let rafId = 0;
  let lastFrame = 0;

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  let periodEl: HTMLElement;
  let displacementChip: { setValue(text: string): void };
  let forceChip: { setValue(text: string): void };
  let playButton: HTMLButtonElement;
  let slowButton: HTMLButtonElement;
  let stiffnessCard: ParameterCard;
  let massCard: ParameterCard;
  let dampingCard: ParameterCard;
  let amplitudeCard: ParameterCard;

  function period(): number {
    return 2 * Math.PI * Math.sqrt(params.massKg / params.springConstant);
  }

  function reset(): void {
    position = params.amplitude;
    velocity = 0;
  }

  function colors() {
    return theme === "dark"
      ? {
          wall: "rgba(255,255,255,0.25)",
          coil: "#9a9a9a",
          block: "#3ea6ff",
          blockEdge: "#1e88e5",
          grid: "rgba(255,255,255,0.055)",
          axis: "rgba(255,255,255,0.16)",
          soft: "rgba(255,255,255,0.45)",
          ambient: "rgba(62,120,255,0.07)",
          glow: "rgba(62,166,255,0.55)",
          marker: "rgba(167,139,250,0.85)",
        }
      : {
          wall: "rgba(0,0,0,0.3)",
          coil: "#707070",
          block: "#4a9bff",
          blockEdge: "#0b57c9",
          grid: "rgba(0,0,0,0.05)",
          axis: "rgba(0,0,0,0.18)",
          soft: "rgba(15,15,15,0.45)",
          ambient: "rgba(26,115,232,0.06)",
          glow: "rgba(6,95,212,0.35)",
          marker: "rgba(124,58,237,0.85)",
        };
  }

  function layout(width: number) {
    const wallX = 46;
    const equilibriumX = width * 0.55;
    const pixelsPerMeter = Math.min(120, (width - wallX - 120) / 2.2);
    return { wallX, equilibriumX, pixelsPerMeter, floorY: CANVAS_HEIGHT - 62 };
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    context.clearRect(0, 0, width, height);
    const palette = colors();
    const { wallX, equilibriumX, pixelsPerMeter, floorY } = layout(width);
    const blockSize = 34 + Math.cbrt(params.massKg) * 12;
    const blockX = equilibriumX + position * pixelsPerMeter;
    const blockY = floorY - blockSize;

    const ambient = context.createRadialGradient(equilibriumX, floorY - 40, 20, equilibriumX, floorY - 40, width * 0.5);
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

    context.strokeStyle = palette.axis;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(16, floorY);
    context.lineTo(width - 16, floorY);
    context.stroke();

    context.strokeStyle = palette.wall;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(wallX, floorY - 120);
    context.lineTo(wallX, floorY);
    context.stroke();
    context.lineWidth = 1;
    context.strokeStyle = palette.grid;
    for (let y = floorY - 112; y < floorY; y += 14) {
      context.beginPath();
      context.moveTo(wallX, y);
      context.lineTo(wallX - 9, y + 8);
      context.stroke();
    }

    context.strokeStyle = palette.marker;
    context.setLineDash([3, 6]);
    context.beginPath();
    context.moveTo(equilibriumX, floorY - 110);
    context.lineTo(equilibriumX, floorY);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = palette.soft;
    context.font = "500 10px Roboto, Arial, sans-serif";
    context.textAlign = "center";
    context.fillText("x = 0", equilibriumX, floorY - 116);

    const coilCount = 12;
    const coilStart = wallX + 4;
    const coilEnd = blockX - blockSize / 2;
    const coilY = blockY + blockSize / 2;
    const coilAmplitude = 12;
    context.strokeStyle = palette.coil;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(coilStart, coilY);
    for (let index = 0; index <= coilCount; index += 1) {
      const x = coilStart + ((coilEnd - coilStart) * index) / coilCount;
      const y = coilY + (index % 2 === 0 ? -coilAmplitude : coilAmplitude) * (index === 0 || index === coilCount ? 0 : 1);
      context.lineTo(x, y);
    }
    context.lineTo(coilEnd, coilY);
    context.stroke();
    context.lineWidth = 1;

    context.save();
    context.shadowColor = palette.glow;
    context.shadowBlur = dragging ? 24 : 12;
    const gradient = context.createLinearGradient(blockX - blockSize / 2, blockY, blockX + blockSize / 2, blockY + blockSize);
    gradient.addColorStop(0, palette.block);
    gradient.addColorStop(1, palette.blockEdge);
    context.fillStyle = gradient;
    context.beginPath();
    context.roundRect(blockX - blockSize / 2, blockY, blockSize, blockSize, 8);
    context.fill();
    context.restore();
    context.fillStyle = "#ffffff";
    context.font = "500 12px Roboto, Arial, sans-serif";
    context.textAlign = "center";
    context.fillText(`${params.massKg.toFixed(1)} kg`, blockX, blockY + blockSize / 2 + 4);
  }

  function frame(now: number): void {
    rafId = requestAnimationFrame(frame);
    const elapsed = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    if (running && !dragging && !document.hidden) {
      const timeScale = slowMotion ? 0.25 : 1;
      const steps = 8;
      const dt = (elapsed * timeScale) / steps;
      for (let step = 0; step < steps; step += 1) {
        const accel = (-params.springConstant / params.massKg) * position - params.damping * velocity;
        velocity += accel * dt;
        position += velocity * dt;
      }
    }
    draw();
    periodEl.textContent = `T ≈ ${period().toFixed(2)} s`;
    displacementChip.setValue(`${position.toFixed(2)} m`);
    forceChip.setValue(`${(-params.springConstant * position).toFixed(1)} N`);
  }

  function syncPlayButton(): void {
    playButton.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
    playButton.setAttribute("aria-label", running ? "Pause oscillation" : "Play oscillation");
    playButton.title = running ? "Pause" : "Play";
  }

  function applyParams(next: SpringParams): void {
    params = next;
    stiffnessCard.setValue(params.springConstant);
    massCard.setValue(params.massKg);
    dampingCard.setValue(params.damping);
    amplitudeCard.setValue(params.amplitude);
    reset();
  }

  return {
    id: "spring",
    title: "Spring oscillator",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = asSpringParams(incoming);

      const { stage, canvas: stageCanvas, hud } = createStage(
        CANVAS_HEIGHT,
        "Mass on a spring, drag the block to displace it",
      );
      canvas = stageCanvas;
      canvas.style.touchAction = "none";
      canvas.style.cursor = "grab";

      canvas.addEventListener("pointerdown", (event) => {
        dragging = true;
        canvas.style.cursor = "grabbing";
        canvas.setPointerCapture(event.pointerId);
        movePointer(event);
      });
      const movePointer = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const width = canvas.width / devicePixelRatio;
        const { equilibriumX, pixelsPerMeter } = layout(width);
        const x = ((event.clientX - rect.left) / rect.width) * width;
        position = Math.min(2, Math.max(-2, (x - equilibriumX) / pixelsPerMeter));
        velocity = 0;
      };
      canvas.addEventListener("pointermove", (event) => {
        if (dragging) movePointer(event);
      });
      const release = () => {
        dragging = false;
        canvas.style.cursor = "grab";
      };
      canvas.addEventListener("pointerup", release);
      canvas.addEventListener("pointercancel", release);

      const leftCluster = hud.addChipCluster("top-left");
      displacementChip = hud.addChip(leftCluster, "x");
      forceChip = hud.addChip(leftCluster, "F");

      const rightCluster = hud.addChipCluster("top-right");
      const periodChip = hud.addChip(rightCluster, "Period");
      periodEl = periodChip.root.querySelector(".fw-hud-value") as HTMLElement;
      periodEl.classList.add("ll-readout", "fw-hero");
      periodEl.setAttribute("role", "status");
      periodEl.setAttribute("aria-live", "polite");

      const toolbar = hud.addToolbar();
      playButton = iconButton("Pause oscillation", PAUSE_ICON, () => {
        running = !running;
        syncPlayButton();
      });
      slowButton = iconButton("Slow motion", SLOW_ICON, () => {
        slowMotion = !slowMotion;
        slowButton.classList.toggle("on", slowMotion);
      });
      const resetButton = iconButton("Reset block", RESET_ICON, () => {
        reset();
        running = true;
        syncPlayButton();
      });
      toolbar.append(playButton, slowButton, resetButton);

      stiffnessCard = parameterCard(
        "Spring constant",
        1,
        100,
        1,
        params.springConstant,
        (v) => `${Math.round(v)} N/m`,
        (v) => {
          params = { ...params, springConstant: v };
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
      amplitudeCard = parameterCard(
        "Amplitude",
        0.2,
        2,
        0.05,
        params.amplitude,
        (v) => `${v.toFixed(2)} m`,
        (v) => {
          params = { ...params, amplitude: v };
          reset();
        },
      );

      container.append(
        stage,
        parameterGrid(stiffnessCard.root, massCard.root, dampingCard.root, amplitudeCard.root),
      );

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      syncPlayButton();
      reset();
      lastFrame = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    update(incoming) {
      applyParams(asSpringParams(incoming));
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
