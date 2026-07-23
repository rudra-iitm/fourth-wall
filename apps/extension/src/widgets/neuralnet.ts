import type { NeuralnetParams, Theme, WidgetParams } from "../shared/spec.js";
import { actionButton } from "./controls.js";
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

const RESET_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>`;

const CANVAS_HEIGHT = 260;
const GRID_W = 72;
const GRID_H = 48;
const POINTS = 220;
const STEPS_PER_FRAME = 24;

interface Sample {
  x: number;
  y: number;
  label: number;
}

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function makeDataset(name: NeuralnetParams["dataset"]): Sample[] {
  const random = seededRandom(name === "xor" ? 7 : name === "circles" ? 11 : 13);
  const gauss = () => {
    const a = Math.max(random(), 1e-9);
    const b = random();
    return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
  };
  const samples: Sample[] = [];
  for (let index = 0; index < POINTS; index += 1) {
    if (name === "xor") {
      const x = random() * 2 - 1;
      const y = random() * 2 - 1;
      samples.push({ x, y, label: x * y > 0 ? 1 : 0 });
    } else if (name === "circles") {
      const label = index % 2;
      const radius = label === 0 ? random() * 0.45 : 0.7 + random() * 0.3;
      const angle = random() * Math.PI * 2;
      samples.push({
        x: radius * Math.cos(angle) + gauss() * 0.03,
        y: radius * Math.sin(angle) + gauss() * 0.03,
        label,
      });
    } else {
      const label = index % 2;
      const t = random() * Math.PI;
      const x = label === 0 ? Math.cos(t) * 0.7 - 0.35 : -Math.cos(t) * 0.7 + 0.35;
      const y = label === 0 ? Math.sin(t) * 0.7 - 0.15 : -Math.sin(t) * 0.7 + 0.15;
      samples.push({ x: x + gauss() * 0.05, y: y + gauss() * 0.05, label });
    }
  }
  return samples;
}

interface Network {
  hidden: number;
  w1: number[];
  b1: number[];
  w2: number[];
  b2: number;
}

function initNetwork(hidden: number, seed: number): Network {
  const random = seededRandom(seed);
  const spread = Math.sqrt(2 / (2 + hidden));
  const w1 = Array.from({ length: hidden * 2 }, () => (random() * 2 - 1) * spread);
  const b1 = Array.from({ length: hidden }, () => 0);
  const w2 = Array.from({ length: hidden }, () => (random() * 2 - 1) * spread);
  return { hidden, w1, b1, w2, b2: 0 };
}

function activate(kind: NeuralnetParams["activation"], value: number): number {
  if (kind === "relu") return value > 0 ? value : 0;
  if (kind === "sigmoid") return 1 / (1 + Math.exp(-value));
  return Math.tanh(value);
}

function activateDerivative(kind: NeuralnetParams["activation"], activated: number): number {
  if (kind === "relu") return activated > 0 ? 1 : 0;
  if (kind === "sigmoid") return activated * (1 - activated);
  return 1 - activated * activated;
}

export function createNeuralnetWidget(): WidgetModule {
  let params: NeuralnetParams = { dataset: "xor", hiddenNeurons: 6, learningRate: 0.5, activation: "tanh" };
  let theme: Theme = "dark";
  let samples: Sample[] = [];
  let network = initNetwork(6, 1);
  let training = false;
  let epoch = 0;
  let loss = 0;
  let rafId = 0;

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  const gridCanvas = document.createElement("canvas");
  gridCanvas.width = GRID_W;
  gridCanvas.height = GRID_H;
  let lossEl: HTMLElement;
  let trainButton: HTMLButtonElement;
  let rateCard: ParameterCard;
  let hiddenCard: ParameterCard;
  let activationSegment: SegmentedControl;
  let datasetSegment: SegmentedControl;

  function sanitize(incoming: WidgetParams): NeuralnetParams {
    const merged = { ...params, ...(incoming as Partial<NeuralnetParams>) };
    return {
      dataset: ["xor", "circles", "moons"].includes(merged.dataset) ? merged.dataset : "xor",
      hiddenNeurons: Math.round(Math.min(16, Math.max(2, merged.hiddenNeurons))),
      learningRate: Math.min(3, Math.max(0.001, merged.learningRate)),
      activation: ["tanh", "relu", "sigmoid"].includes(merged.activation)
        ? merged.activation
        : "tanh",
    };
  }

  function forward(x: number, y: number, activations?: number[]): number {
    let output = network.b2;
    for (let h = 0; h < network.hidden; h += 1) {
      const pre = network.w1[h * 2]! * x + network.w1[h * 2 + 1]! * y + network.b1[h]!;
      const post = activate(params.activation, pre);
      if (activations) activations[h] = post;
      output += network.w2[h]! * post;
    }
    return 1 / (1 + Math.exp(-output));
  }

  function trainStep(): void {
    const gradW1 = new Array<number>(network.hidden * 2).fill(0);
    const gradB1 = new Array<number>(network.hidden).fill(0);
    const gradW2 = new Array<number>(network.hidden).fill(0);
    let gradB2 = 0;
    let total = 0;
    const activations = new Array<number>(network.hidden).fill(0);
    for (const sample of samples) {
      const prediction = forward(sample.x, sample.y, activations);
      const clamped = Math.min(1 - 1e-7, Math.max(1e-7, prediction));
      total -= sample.label * Math.log(clamped) + (1 - sample.label) * Math.log(1 - clamped);
      const delta = prediction - sample.label;
      gradB2 += delta;
      for (let h = 0; h < network.hidden; h += 1) {
        const post = activations[h]!;
        gradW2[h]! += delta * post;
        const hiddenDelta = delta * network.w2[h]! * activateDerivative(params.activation, post);
        gradW1[h * 2]! += hiddenDelta * sample.x;
        gradW1[h * 2 + 1]! += hiddenDelta * sample.y;
        gradB1[h]! += hiddenDelta;
      }
    }
    const scale = params.learningRate / samples.length;
    for (let i = 0; i < gradW1.length; i += 1) network.w1[i]! -= scale * gradW1[i]!;
    for (let h = 0; h < network.hidden; h += 1) {
      network.b1[h]! -= scale * gradB1[h]!;
      network.w2[h]! -= scale * gradW2[h]!;
    }
    network.b2 -= scale * gradB2;
    loss = total / samples.length;
    epoch += 1;
  }

  const lossHistory: number[] = [];

  function classColors() {
    return theme === "dark"
      ? {
          a: [62, 166, 255] as const,
          b: [255, 109, 63] as const,
          dotA: "#3ea6ff",
          dotB: "#ff6d3f",
          spark: "rgba(62,166,255,0.9)",
          sparkFill: "rgba(62,166,255,0.15)",
          sparkBg: "rgba(0,0,0,0.35)",
        }
      : {
          a: [6, 95, 212] as const,
          b: [214, 69, 8] as const,
          dotA: "#065fd4",
          dotB: "#d64508",
          spark: "rgba(6,95,212,0.9)",
          sparkFill: "rgba(6,95,212,0.12)",
          sparkBg: "rgba(255,255,255,0.55)",
        };
  }

  function drawBoundary(): void {
    const gridContext = gridCanvas.getContext("2d");
    if (!gridContext) return;
    const image = gridContext.createImageData(GRID_W, GRID_H);
    const palette = classColors();
    for (let gy = 0; gy < GRID_H; gy += 1) {
      for (let gx = 0; gx < GRID_W; gx += 1) {
        const x = (gx / (GRID_W - 1)) * 2.4 - 1.2;
        const y = 1.2 - (gy / (GRID_H - 1)) * 2.4;
        const p = forward(x, y);
        const mix = p;
        const offset = (gy * GRID_W + gx) * 4;
        image.data[offset] = Math.round(palette.a[0] * mix + palette.b[0] * (1 - mix));
        image.data[offset + 1] = Math.round(palette.a[1] * mix + palette.b[1] * (1 - mix));
        image.data[offset + 2] = Math.round(palette.a[2] * mix + palette.b[2] * (1 - mix));
        image.data[offset + 3] = Math.round(46 + 60 * Math.abs(mix - 0.5) * 2);
      }
    }
    gridContext.putImageData(image, 0, 0);
  }

  function drawSparkline(width: number): void {
    if (!context || lossHistory.length < 2) return;
    const palette = classColors();
    const sparkWidth = Math.min(180, width * 0.32);
    const sparkHeight = 44;
    const left = 12;
    const top = CANVAS_HEIGHT - sparkHeight - 12;
    context.save();
    context.fillStyle = palette.sparkBg;
    context.beginPath();
    context.roundRect(left, top, sparkWidth, sparkHeight, 8);
    context.fill();
    const values = lossHistory.slice(-140);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const span = Math.max(1e-6, max - min);
    const pointAt = (index: number) => ({
      x: left + 8 + (index / (values.length - 1)) * (sparkWidth - 16),
      y: top + 8 + (1 - (values[index]! - min) / span) * (sparkHeight - 16),
    });
    context.beginPath();
    context.moveTo(left + 8, top + sparkHeight - 8);
    for (let index = 0; index < values.length; index += 1) {
      const point = pointAt(index);
      context.lineTo(point.x, point.y);
    }
    context.lineTo(left + 8 + (sparkWidth - 16), top + sparkHeight - 8);
    context.closePath();
    context.fillStyle = palette.sparkFill;
    context.fill();
    context.beginPath();
    for (let index = 0; index < values.length; index += 1) {
      const point = pointAt(index);
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    }
    context.strokeStyle = palette.spark;
    context.lineWidth = 1.5;
    context.stroke();
    context.restore();
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    context.clearRect(0, 0, width, CANVAS_HEIGHT);
    drawBoundary();
    context.imageSmoothingEnabled = true;
    context.drawImage(gridCanvas, 0, 0, width, CANVAS_HEIGHT);
    const palette = classColors();
    for (const sample of samples) {
      const px = ((sample.x + 1.2) / 2.4) * width;
      const py = ((1.2 - sample.y) / 2.4) * CANVAS_HEIGHT;
      const color = sample.label === 1 ? palette.dotA : palette.dotB;
      context.save();
      context.shadowColor = color;
      context.shadowBlur = 5;
      context.fillStyle = color;
      context.beginPath();
      context.arc(px, py, 3, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    drawSparkline(width);
  }

  function frame(): void {
    rafId = requestAnimationFrame(frame);
    if (document.hidden) return;
    if (training) {
      for (let step = 0; step < STEPS_PER_FRAME; step += 1) trainStep();
      lossHistory.push(loss);
      if (lossHistory.length > 600) lossHistory.shift();
      lossEl.textContent = `loss ${loss.toFixed(4)} · epoch ${epoch}`;
    }
    draw();
  }

  function rebuild(seed = 1): void {
    samples = makeDataset(params.dataset);
    network = initNetwork(params.hiddenNeurons, seed);
    epoch = 0;
    loss = 0;
    lossHistory.length = 0;
    lossEl.textContent = "loss — · epoch 0";
  }

  function applyParams(next: NeuralnetParams): void {
    const datasetChanged = next.dataset !== params.dataset;
    const shapeChanged =
      next.hiddenNeurons !== params.hiddenNeurons || next.activation !== params.activation;
    params = next;
    rateCard.setValue(params.learningRate);
    hiddenCard.setValue(params.hiddenNeurons);
    activationSegment.setValue(params.activation);
    datasetSegment.setValue(params.dataset);
    if (datasetChanged || shapeChanged) rebuild();
  }

  return {
    id: "neuralnet",
    title: "Neural network trainer",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = sanitize(incoming);

      const { stage, canvas: stageCanvas, hud } = createStage(
        CANVAS_HEIGHT,
        "Decision boundary of the neural network over the dataset",
      );
      canvas = stageCanvas;

      const leftCluster = hud.addChipCluster("top-left");
      const trainingChip = hud.addChip(leftCluster, "Training", "loss — · epoch 0");
      lossEl = trainingChip.root.querySelector(".fw-hud-value") as HTMLElement;
      lossEl.classList.add("ll-readout");
      lossEl.setAttribute("role", "status");
      lossEl.setAttribute("aria-live", "polite");

      const toolbar = hud.addToolbar();
      trainButton = actionButton(
        "Train",
        () => {
          training = !training;
          trainButton.textContent = training ? "Pause" : "Train";
          trainButton.classList.toggle("working", training);
        },
        true,
      );
      const resetButton = iconButton("Reset network", RESET_ICON, () => {
        rebuild((Date.now() % 1000) + 1);
      });
      toolbar.append(trainButton, resetButton);

      rateCard = parameterCard(
        "Learning rate",
        0.01,
        3,
        0.01,
        params.learningRate,
        (v) => v.toFixed(2),
        (v) => {
          params = { ...params, learningRate: v };
        },
      );
      hiddenCard = parameterCard(
        "Hidden neurons",
        2,
        16,
        1,
        params.hiddenNeurons,
        (v) => String(Math.round(v)),
        (v) => {
          params = { ...params, hiddenNeurons: Math.round(v) };
          rebuild();
        },
      );
      activationSegment = segmentedControl(
        "Activation",
        [
          { label: "tanh", value: "tanh" },
          { label: "ReLU", value: "relu" },
          { label: "sigmoid", value: "sigmoid" },
        ],
        params.activation,
        (v) => {
          params = { ...params, activation: v as NeuralnetParams["activation"] };
          rebuild();
        },
      );
      datasetSegment = segmentedControl(
        "Dataset",
        [
          { label: "XOR", value: "xor" },
          { label: "Circles", value: "circles" },
          { label: "Moons", value: "moons" },
        ],
        params.dataset,
        (v) => {
          params = { ...params, dataset: v as NeuralnetParams["dataset"] };
          rebuild();
        },
      );

      container.append(
        stage,
        parameterGrid(datasetSegment.root, activationSegment.root, hiddenCard.root, rateCard.root),
      );

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      rebuild();
      rafId = requestAnimationFrame(frame);
    },
    update(incoming) {
      applyParams(sanitize(incoming));
    },
    setTheme(nextTheme) {
      theme = nextTheme;
    },
    destroy() {
      cancelAnimationFrame(rafId);
      training = false;
      context = null;
    },
  };
}
