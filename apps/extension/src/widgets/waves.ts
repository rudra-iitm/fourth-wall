import type { Theme, WavesParams, WidgetParams } from "../shared/spec.js";
import {
  createStage,
  iconButton,
  parameterCard,
  parameterGrid,
  segmentedControl,
  type ParameterCard,
  type SegmentedControl,
} from "./lab/components.js";
import type { WidgetModule } from "./types.js";

const CANVAS_HEIGHT = 280;
const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
const SLOW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 8.6l-1.2 1.8a8 8 0 0 1-.2 7.6H5.1A8 8 0 0 1 15.6 6.9l1.8-1.2A10 10 0 0 0 3.3 19a2 2 0 0 0 1.7 1h13.9a2 2 0 0 0 1.7-1 10 10 0 0 0-.2-10.4zm-9.8 6.8a2 2 0 0 0 2.8 0l5.7-8.5-8.5 5.7a2 2 0 0 0 0 2.8z"/></svg>`;

function defaultParams(): WavesParams {
  return { amplitude: 20, wavelength: 90, frequency: 1, mode: "single" };
}

function asWavesParams(params: WidgetParams): WavesParams {
  const merged = { ...defaultParams(), ...(params as Partial<WavesParams>) };
  return {
    amplitude: Math.min(50, Math.max(5, merged.amplitude)),
    wavelength: Math.min(220, Math.max(30, merged.wavelength)),
    frequency: Math.min(3, Math.max(0.2, merged.frequency)),
    mode: ["single", "interference", "standing"].includes(merged.mode) ? merged.mode : "single",
  };
}

export function createWavesWidget(): WidgetModule {
  let params = defaultParams();
  let theme: Theme = "dark";
  let time = 0;
  let running = true;
  let slowMotion = false;
  let rafId = 0;
  let lastFrame = 0;

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  let speedEl: HTMLElement;
  let periodChip: { setValue(text: string): void };
  let playButton: HTMLButtonElement;
  let slowButton: HTMLButtonElement;
  let amplitudeCard: ParameterCard;
  let wavelengthCard: ParameterCard;
  let frequencyCard: ParameterCard;
  let modeSegment: SegmentedControl;

  function metersWavelength(): number {
    return params.wavelength / 100;
  }

  function waveSpeed(): number {
    return metersWavelength() * params.frequency;
  }

  function colors() {
    return theme === "dark"
      ? {
          grid: "rgba(255,255,255,0.055)",
          axis: "rgba(255,255,255,0.16)",
          primary: "#3ea6ff",
          secondary: "rgba(255,109,63,0.75)",
          sum: "#a78bfa",
          node: "#fbbf24",
          ambient: "rgba(62,120,255,0.07)",
          soft: "rgba(255,255,255,0.45)",
        }
      : {
          grid: "rgba(0,0,0,0.05)",
          axis: "rgba(0,0,0,0.18)",
          primary: "#065fd4",
          secondary: "rgba(214,69,8,0.7)",
          sum: "#7c3aed",
          node: "#b45309",
          ambient: "rgba(26,115,232,0.06)",
          soft: "rgba(15,15,15,0.45)",
        };
  }

  function waveOne(x: number): number {
    return params.amplitude * Math.sin((2 * Math.PI * x) / params.wavelength - 2 * Math.PI * params.frequency * time);
  }

  function waveTwo(x: number): number {
    return params.amplitude * Math.sin((2 * Math.PI * x) / params.wavelength + 2 * Math.PI * params.frequency * time);
  }

  function drawWave(
    width: number,
    midY: number,
    valueAt: (x: number) => number,
    stroke: string,
    lineWidth: number,
    dashed: boolean,
  ): void {
    if (!context) return;
    context.strokeStyle = stroke;
    context.lineWidth = lineWidth;
    if (dashed) context.setLineDash([4, 6]);
    context.beginPath();
    for (let x = 0; x <= width; x += 2) {
      const y = midY - valueAt(x);
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    context.setLineDash([]);
    context.lineWidth = 1;
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    const midY = height / 2 + 14;
    context.clearRect(0, 0, width, height);
    const palette = colors();

    const ambient = context.createRadialGradient(width / 2, midY, 20, width / 2, midY, width * 0.6);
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
    context.beginPath();
    context.moveTo(0, midY);
    context.lineTo(width, midY);
    context.stroke();

    context.strokeStyle = palette.soft;
    context.beginPath();
    context.moveTo(20, midY - params.amplitude);
    context.lineTo(20, midY);
    context.stroke();
    context.fillStyle = palette.soft;
    context.font = "500 10px Roboto, Arial, sans-serif";
    context.textAlign = "left";
    context.fillText("A", 24, midY - params.amplitude / 2);

    if (params.mode === "single") {
      drawWave(width, midY, waveOne, palette.primary, 2.5, false);
      const startX = ((params.frequency * time * params.wavelength) % params.wavelength) + 30;
      context.strokeStyle = palette.soft;
      context.setLineDash([3, 5]);
      context.beginPath();
      context.moveTo(startX, midY - params.amplitude - 12);
      context.lineTo(startX + params.wavelength, midY - params.amplitude - 12);
      context.stroke();
      context.setLineDash([]);
      context.textAlign = "center";
      context.fillText("λ", startX + params.wavelength / 2, midY - params.amplitude - 18);
    } else {
      drawWave(width, midY, waveOne, palette.primary, 1.5, true);
      drawWave(width, midY, waveTwo, palette.secondary, 1.5, true);
      drawWave(width, midY, (x) => waveOne(x) + waveTwo(x), palette.sum, 2.5, false);
      if (params.mode === "standing") {
        context.fillStyle = palette.node;
        for (let x = 0; x <= width; x += params.wavelength / 2) {
          context.beginPath();
          context.arc(x, midY, 3.5, 0, Math.PI * 2);
          context.fill();
        }
        context.fillStyle = palette.soft;
        context.textAlign = "left";
        context.fillText("nodes", 8, midY + 18);
      }
    }
  }

  function frame(now: number): void {
    rafId = requestAnimationFrame(frame);
    const elapsed = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    if (running && !document.hidden) {
      time += elapsed * (slowMotion ? 0.25 : 1);
    }
    draw();
    speedEl.textContent = `v ≈ ${waveSpeed().toFixed(2)} m/s`;
    periodChip.setValue(`${(1 / params.frequency).toFixed(2)} s`);
  }

  function syncPlayButton(): void {
    playButton.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
    playButton.setAttribute("aria-label", running ? "Pause wave" : "Play wave");
    playButton.title = running ? "Pause" : "Play";
  }

  function applyParams(next: WavesParams): void {
    params = next;
    amplitudeCard.setValue(params.amplitude);
    wavelengthCard.setValue(params.wavelength);
    frequencyCard.setValue(params.frequency);
    modeSegment.setValue(params.mode);
  }

  return {
    id: "waves",
    title: "Wave studio",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = asWavesParams(incoming);

      const { stage, canvas: stageCanvas, hud } = createStage(
        CANVAS_HEIGHT,
        "Traveling wave visualization with amplitude and wavelength",
      );
      canvas = stageCanvas;

      const leftCluster = hud.addChipCluster("top-left");
      periodChip = hud.addChip(leftCluster, "Period");

      const rightCluster = hud.addChipCluster("top-right");
      const speedChip = hud.addChip(rightCluster, "Speed");
      speedEl = speedChip.root.querySelector(".fw-hud-value") as HTMLElement;
      speedEl.classList.add("ll-readout", "fw-hero");
      speedEl.setAttribute("role", "status");
      speedEl.setAttribute("aria-live", "polite");

      const toolbar = hud.addToolbar();
      playButton = iconButton("Pause wave", PAUSE_ICON, () => {
        running = !running;
        syncPlayButton();
      });
      slowButton = iconButton("Slow motion", SLOW_ICON, () => {
        slowMotion = !slowMotion;
        slowButton.classList.toggle("on", slowMotion);
      });
      toolbar.append(playButton, slowButton);

      amplitudeCard = parameterCard(
        "Amplitude",
        5,
        50,
        1,
        params.amplitude,
        (v) => `${(v / 100).toFixed(2)} m`,
        (v) => {
          params = { ...params, amplitude: v };
        },
      );
      wavelengthCard = parameterCard(
        "Wavelength",
        30,
        220,
        1,
        params.wavelength,
        (v) => `${(v / 100).toFixed(2)} m`,
        (v) => {
          params = { ...params, wavelength: v };
        },
      );
      frequencyCard = parameterCard(
        "Frequency",
        0.2,
        3,
        0.05,
        params.frequency,
        (v) => `${v.toFixed(2)} Hz`,
        (v) => {
          params = { ...params, frequency: v };
        },
      );
      modeSegment = segmentedControl(
        "Mode",
        [
          { label: "Single", value: "single" },
          { label: "Interference", value: "interference" },
          { label: "Standing", value: "standing" },
        ],
        params.mode,
        (v) => {
          params = { ...params, mode: v as WavesParams["mode"] };
        },
      );

      container.append(
        stage,
        parameterGrid(amplitudeCard.root, wavelengthCard.root, frequencyCard.root, modeSegment.root),
      );

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      syncPlayButton();
      lastFrame = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    update(incoming) {
      applyParams(asWavesParams(incoming));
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
