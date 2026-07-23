import type { DerivativeParams, Theme, WidgetParams } from "../shared/spec.js";
import {
  createStage,
  parameterCard,
  parameterGrid,
  segmentedControl,
  type ParameterCard,
  type SegmentedControl,
} from "./lab/components.js";
import type { WidgetModule } from "./types.js";

const CANVAS_HEIGHT = 300;

interface CurveDefinition {
  label: string;
  value: (x: number) => number;
  slope: (x: number) => number;
}

const CURVES: Record<DerivativeParams["functionType"], CurveDefinition> = {
  sine: {
    label: "f(x) = sin(x)",
    value: (x) => Math.sin(x),
    slope: (x) => Math.cos(x),
  },
  parabola: {
    label: "f(x) = x²/2",
    value: (x) => (x * x) / 2,
    slope: (x) => x,
  },
  cubic: {
    label: "f(x) = x³/4 − x",
    value: (x) => (x * x * x) / 4 - x,
    slope: (x) => (3 * x * x) / 4 - 1,
  },
  exponential: {
    label: "f(x) = eˣ/3",
    value: (x) => Math.exp(x) / 3,
    slope: (x) => Math.exp(x) / 3,
  },
};

function defaultParams(): DerivativeParams {
  return { functionType: "parabola", pointX: 1, secantWidth: 1 };
}

function asDerivativeParams(params: WidgetParams): DerivativeParams {
  const merged = { ...defaultParams(), ...(params as Partial<DerivativeParams>) };
  return {
    functionType: ["sine", "parabola", "cubic", "exponential"].includes(merged.functionType)
      ? merged.functionType
      : "parabola",
    pointX: Math.min(3, Math.max(-3, merged.pointX)),
    secantWidth: Math.min(2, Math.max(0.05, merged.secantWidth)),
  };
}

export function createDerivativeWidget(): WidgetModule {
  let params = defaultParams();
  let theme: Theme = "dark";
  let dragging = false;
  let rafId = 0;

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  let slopeEl: HTMLElement;
  let tangentChip: { setValue(text: string): void };
  let functionChip: { setValue(text: string): void };
  let functionSegment: SegmentedControl;
  let pointCard: ParameterCard;
  let widthCard: ParameterCard;

  const X_RANGE = 8;
  const Y_RANGE = 6;

  function curve(): CurveDefinition {
    return CURVES[params.functionType];
  }

  function secantSlope(): number {
    const { value } = curve();
    const h = params.secantWidth;
    return (value(params.pointX + h / 2) - value(params.pointX - h / 2)) / h;
  }

  function colors() {
    return theme === "dark"
      ? {
          grid: "rgba(255,255,255,0.055)",
          axis: "rgba(255,255,255,0.2)",
          curve: "#3ea6ff",
          secant: "#fbbf24",
          tangent: "rgba(167,139,250,0.9)",
          point: "#7cc4ff",
          soft: "rgba(255,255,255,0.45)",
          ambient: "rgba(62,120,255,0.07)",
          glow: "rgba(62,166,255,0.55)",
        }
      : {
          grid: "rgba(0,0,0,0.05)",
          axis: "rgba(0,0,0,0.25)",
          curve: "#065fd4",
          secant: "#b45309",
          tangent: "rgba(124,58,237,0.9)",
          point: "#4a9bff",
          soft: "rgba(15,15,15,0.45)",
          ambient: "rgba(26,115,232,0.06)",
          glow: "rgba(6,95,212,0.35)",
        };
  }

  function toScreen(width: number, x: number, y: number): { sx: number; sy: number } {
    return {
      sx: width / 2 + (x / (X_RANGE / 2)) * (width / 2 - 20),
      sy: CANVAS_HEIGHT / 2 - (y / (Y_RANGE / 2)) * (CANVAS_HEIGHT / 2 - 20),
    };
  }

  function fromScreenX(width: number, sx: number): number {
    return ((sx - width / 2) / (width / 2 - 20)) * (X_RANGE / 2);
  }

  function drawLineThrough(width: number, x0: number, y0: number, slope: number, stroke: string, dashed: boolean): void {
    if (!context) return;
    const spanX = X_RANGE;
    const x1 = x0 - spanX;
    const x2 = x0 + spanX;
    const start = toScreen(width, x1, y0 + slope * (x1 - x0));
    const end = toScreen(width, x2, y0 + slope * (x2 - x0));
    context.strokeStyle = stroke;
    context.lineWidth = 2;
    if (dashed) context.setLineDash([5, 6]);
    context.beginPath();
    context.moveTo(start.sx, start.sy);
    context.lineTo(end.sx, end.sy);
    context.stroke();
    context.setLineDash([]);
    context.lineWidth = 1;
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    context.clearRect(0, 0, width, height);
    const palette = colors();

    const ambient = context.createRadialGradient(width / 2, height / 2, 20, width / 2, height / 2, width * 0.55);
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
    const origin = toScreen(width, 0, 0);
    context.beginPath();
    context.moveTo(0, origin.sy);
    context.lineTo(width, origin.sy);
    context.moveTo(origin.sx, 0);
    context.lineTo(origin.sx, height);
    context.stroke();
    context.fillStyle = palette.soft;
    context.font = "500 10px Roboto, Arial, sans-serif";
    context.textAlign = "center";
    for (let tick = -3; tick <= 3; tick += 1) {
      if (tick === 0) continue;
      const { sx, sy } = toScreen(width, tick, 0);
      context.beginPath();
      context.moveTo(sx, sy - 3);
      context.lineTo(sx, sy + 3);
      context.stroke();
      context.fillText(String(tick), sx, sy + 14);
    }

    const { value } = curve();
    context.strokeStyle = palette.curve;
    context.lineWidth = 2.5;
    context.beginPath();
    let started = false;
    for (let sx = 0; sx <= width; sx += 2) {
      const x = fromScreenX(width, sx);
      const y = value(x);
      if (Math.abs(y) > Y_RANGE) {
        started = false;
        continue;
      }
      const point = toScreen(width, x, y);
      if (!started) {
        context.moveTo(point.sx, point.sy);
        started = true;
      } else {
        context.lineTo(point.sx, point.sy);
      }
    }
    context.stroke();
    context.lineWidth = 1;

    const x0 = params.pointX;
    const y0 = value(x0);
    drawLineThrough(width, x0, y0, curve().slope(x0), palette.tangent, true);
    drawLineThrough(width, x0, y0, secantSlope(), palette.secant, false);

    const h = params.secantWidth;
    const left = toScreen(width, x0 - h / 2, value(x0 - h / 2));
    const right = toScreen(width, x0 + h / 2, value(x0 + h / 2));
    context.fillStyle = palette.secant;
    for (const endpoint of [left, right]) {
      context.beginPath();
      context.arc(endpoint.sx, endpoint.sy, 4, 0, Math.PI * 2);
      context.fill();
    }

    const pointScreen = toScreen(width, x0, y0);
    context.save();
    context.shadowColor = palette.glow;
    context.shadowBlur = dragging ? 22 : 12;
    context.fillStyle = palette.point;
    context.beginPath();
    context.arc(pointScreen.sx, pointScreen.sy, 7, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function updateReadouts(): void {
    slopeEl.textContent = `m ≈ ${secantSlope().toFixed(3)}`;
    tangentChip.setValue(curve().slope(params.pointX).toFixed(3));
    functionChip.setValue(curve().label);
  }

  function frame(): void {
    rafId = requestAnimationFrame(frame);
    if (document.hidden) return;
    draw();
    updateReadouts();
  }

  function applyParams(next: DerivativeParams): void {
    params = next;
    functionSegment.setValue(params.functionType);
    pointCard.setValue(params.pointX);
    widthCard.setValue(params.secantWidth);
  }

  return {
    id: "derivative",
    title: "Tangent explorer",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = asDerivativeParams(incoming);

      const { stage, canvas: stageCanvas, hud } = createStage(
        CANVAS_HEIGHT,
        "Function curve with a draggable point, secant and tangent lines",
      );
      canvas = stageCanvas;
      canvas.style.touchAction = "none";
      canvas.style.cursor = "grab";

      const movePointer = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const width = canvas.width / devicePixelRatio;
        const sx = ((event.clientX - rect.left) / rect.width) * width;
        const x = Math.min(3, Math.max(-3, fromScreenX(width, sx)));
        params = { ...params, pointX: x };
        pointCard.setValue(x);
      };
      canvas.addEventListener("pointerdown", (event) => {
        dragging = true;
        canvas.style.cursor = "grabbing";
        canvas.setPointerCapture(event.pointerId);
        movePointer(event);
      });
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
      functionChip = hud.addChip(leftCluster, "f");
      tangentChip = hud.addChip(leftCluster, "f′(x)");

      const rightCluster = hud.addChipCluster("top-right");
      const slopeChip = hud.addChip(rightCluster, "Secant slope");
      slopeEl = slopeChip.root.querySelector(".fw-hud-value") as HTMLElement;
      slopeEl.classList.add("ll-readout", "fw-hero");
      slopeEl.setAttribute("role", "status");
      slopeEl.setAttribute("aria-live", "polite");

      functionSegment = segmentedControl(
        "Function",
        [
          { label: "sin", value: "sine" },
          { label: "x²", value: "parabola" },
          { label: "x³", value: "cubic" },
          { label: "eˣ", value: "exponential" },
        ],
        params.functionType,
        (v) => {
          params = { ...params, functionType: v as DerivativeParams["functionType"] };
        },
      );
      pointCard = parameterCard(
        "Point x",
        -3,
        3,
        0.05,
        params.pointX,
        (v) => v.toFixed(2),
        (v) => {
          params = { ...params, pointX: v };
        },
      );
      widthCard = parameterCard(
        "Secant width h",
        0.05,
        2,
        0.05,
        params.secantWidth,
        (v) => v.toFixed(2),
        (v) => {
          params = { ...params, secantWidth: v };
        },
      );

      container.append(
        stage,
        parameterGrid(functionSegment.root, pointCard.root, widthCard.root),
      );

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      rafId = requestAnimationFrame(frame);
    },
    update(incoming) {
      applyParams(asDerivativeParams(incoming));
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
