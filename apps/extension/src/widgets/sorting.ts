import type { SortingParams, Theme, WidgetParams } from "../shared/spec.js";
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
const SHUFFLE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 9.2 7.7 6.3 4 10V4h6l-2.3 2.3 2.9 2.9-1.4 1.4zM14 4h6v6l-2.3-2.3L6.4 19H4v-2.4L16.3 5.3 14 4z" transform="scale(1 1)"/><path d="M20 14v6h-6l2.3-2.3-3.2-3.2 1.4-1.4 3.2 3.2L20 14z"/></svg>`;

type SortStep =
  | { kind: "compare"; a: number; b: number }
  | { kind: "swap"; a: number; b: number }
  | { kind: "done" };

function defaultParams(): SortingParams {
  return { algorithm: "bubble", arraySize: 24, speed: 1 };
}

function asSortingParams(params: WidgetParams): SortingParams {
  const merged = { ...defaultParams(), ...(params as Partial<SortingParams>) };
  return {
    algorithm: ["bubble", "insertion", "selection", "quick"].includes(merged.algorithm)
      ? merged.algorithm
      : "bubble",
    arraySize: Math.round(Math.min(60, Math.max(8, merged.arraySize))),
    speed: Math.min(4, Math.max(0.25, merged.speed)),
  };
}

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function* bubbleSteps(values: number[]): Generator<SortStep> {
  for (let end = values.length - 1; end > 0; end -= 1) {
    for (let index = 0; index < end; index += 1) {
      yield { kind: "compare", a: index, b: index + 1 };
      if (values[index]! > values[index + 1]!) {
        [values[index], values[index + 1]] = [values[index + 1]!, values[index]!];
        yield { kind: "swap", a: index, b: index + 1 };
      }
    }
  }
  yield { kind: "done" };
}

function* insertionSteps(values: number[]): Generator<SortStep> {
  for (let index = 1; index < values.length; index += 1) {
    let cursor = index;
    while (cursor > 0) {
      yield { kind: "compare", a: cursor - 1, b: cursor };
      if (values[cursor - 1]! > values[cursor]!) {
        [values[cursor - 1], values[cursor]] = [values[cursor]!, values[cursor - 1]!];
        yield { kind: "swap", a: cursor - 1, b: cursor };
        cursor -= 1;
      } else {
        break;
      }
    }
  }
  yield { kind: "done" };
}

function* selectionSteps(values: number[]): Generator<SortStep> {
  for (let index = 0; index < values.length - 1; index += 1) {
    let smallest = index;
    for (let scan = index + 1; scan < values.length; scan += 1) {
      yield { kind: "compare", a: smallest, b: scan };
      if (values[scan]! < values[smallest]!) smallest = scan;
    }
    if (smallest !== index) {
      [values[index], values[smallest]] = [values[smallest]!, values[index]!];
      yield { kind: "swap", a: index, b: smallest };
    }
  }
  yield { kind: "done" };
}

function* quickSteps(values: number[]): Generator<SortStep> {
  const stack: Array<[number, number]> = [[0, values.length - 1]];
  while (stack.length > 0) {
    const [low, high] = stack.pop()!;
    if (low >= high) continue;
    const pivot = values[high]!;
    let boundary = low - 1;
    for (let scan = low; scan < high; scan += 1) {
      yield { kind: "compare", a: scan, b: high };
      if (values[scan]! < pivot) {
        boundary += 1;
        if (boundary !== scan) {
          [values[boundary], values[scan]] = [values[scan]!, values[boundary]!];
          yield { kind: "swap", a: boundary, b: scan };
        }
      }
    }
    boundary += 1;
    if (boundary !== high) {
      [values[boundary], values[high]] = [values[high]!, values[boundary]!];
      yield { kind: "swap", a: boundary, b: high };
    }
    stack.push([low, boundary - 1], [boundary + 1, high]);
  }
  yield { kind: "done" };
}

const stepGenerators = {
  bubble: bubbleSteps,
  insertion: insertionSteps,
  selection: selectionSteps,
  quick: quickSteps,
};

export function createSortingWidget(): WidgetModule {
  let params = defaultParams();
  let theme: Theme = "dark";
  let values: number[] = [];
  let iterator: Generator<SortStep> | null = null;
  let running = false;
  let finished = false;
  let comparisons = 0;
  let swaps = 0;
  let highlight: { a: number; b: number; kind: "compare" | "swap" } | null = null;
  let shuffleSeed = 5;
  let stepBudget = 0;
  let rafId = 0;
  let lastFrame = 0;

  let canvas: HTMLCanvasElement;
  let context: CanvasRenderingContext2D | null = null;
  let comparisonsEl: HTMLElement;
  let swapsChip: { setValue(text: string): void };
  let playButton: HTMLButtonElement;
  let algorithmSegment: SegmentedControl;
  let sizeCard: ParameterCard;
  let speedCard: ParameterCard;

  function rebuild(): void {
    const random = seededRandom(shuffleSeed);
    values = Array.from({ length: params.arraySize }, () => 0.08 + random() * 0.92);
    iterator = stepGenerators[params.algorithm]([...values].length ? values : values);
    comparisons = 0;
    swaps = 0;
    finished = false;
    highlight = null;
    stepBudget = 0;
  }

  function colors() {
    return theme === "dark"
      ? {
          bar: "#3ea6ff",
          barTop: "#7cc4ff",
          compare: "#fbbf24",
          swap: "#ff6d3f",
          done: "#2ba640",
          grid: "rgba(255,255,255,0.055)",
          ambient: "rgba(62,120,255,0.07)",
        }
      : {
          bar: "#065fd4",
          barTop: "#4a9bff",
          compare: "#b45309",
          swap: "#d64508",
          done: "#1e7e34",
          grid: "rgba(0,0,0,0.05)",
          ambient: "rgba(26,115,232,0.06)",
        };
  }

  function draw(): void {
    if (!context) return;
    const width = canvas.width / devicePixelRatio;
    const height = CANVAS_HEIGHT;
    context.clearRect(0, 0, width, height);
    const palette = colors();

    const ambient = context.createRadialGradient(width / 2, height * 0.6, 20, width / 2, height * 0.6, width * 0.6);
    ambient.addColorStop(0, palette.ambient);
    ambient.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = ambient;
    context.fillRect(0, 0, width, height);

    const padding = 24;
    const gap = Math.max(2, 8 - Math.floor(values.length / 12));
    const barWidth = (width - padding * 2 - gap * (values.length - 1)) / values.length;
    const baseY = height - 34;
    const maxBarHeight = height - 90;

    values.forEach((value, index) => {
      const x = padding + index * (barWidth + gap);
      const barHeight = value * maxBarHeight;
      let fill = palette.bar;
      let top = palette.barTop;
      if (finished) {
        fill = palette.done;
        top = palette.done;
      } else if (highlight && (index === highlight.a || index === highlight.b)) {
        fill = highlight.kind === "swap" ? palette.swap : palette.compare;
        top = fill;
      }
      const gradient = context!.createLinearGradient(0, baseY - barHeight, 0, baseY);
      gradient.addColorStop(0, top);
      gradient.addColorStop(1, fill);
      context!.fillStyle = gradient;
      context!.beginPath();
      context!.roundRect(x, baseY - barHeight, barWidth, barHeight, Math.min(4, barWidth / 2));
      context!.fill();
    });
  }

  function advance(steps: number): void {
    if (!iterator || finished) return;
    for (let count = 0; count < steps; count += 1) {
      const next = iterator.next();
      if (next.done) break;
      const step = next.value;
      if (step.kind === "compare") {
        comparisons += 1;
        highlight = { a: step.a, b: step.b, kind: "compare" };
      } else if (step.kind === "swap") {
        swaps += 1;
        highlight = { a: step.a, b: step.b, kind: "swap" };
      } else {
        finished = true;
        running = false;
        highlight = null;
        syncPlayButton();
        break;
      }
    }
  }

  function frame(now: number): void {
    rafId = requestAnimationFrame(frame);
    const elapsed = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    if (running && !document.hidden) {
      stepBudget += elapsed * params.speed * 40;
      const steps = Math.floor(stepBudget);
      if (steps > 0) {
        stepBudget -= steps;
        advance(steps);
      }
    }
    draw();
    comparisonsEl.textContent = `${comparisons} comparisons`;
    swapsChip.setValue(String(swaps));
  }

  function syncPlayButton(): void {
    playButton.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
    playButton.setAttribute("aria-label", running ? "Pause sorting" : "Play sorting");
    playButton.title = running ? "Pause" : "Sort";
  }

  function applyParams(next: SortingParams): void {
    params = next;
    algorithmSegment.setValue(params.algorithm);
    sizeCard.setValue(params.arraySize);
    speedCard.setValue(params.speed);
    rebuild();
    running = true;
    syncPlayButton();
  }

  return {
    id: "sorting",
    title: "Sorting visualizer",
    mount(container, incoming, initialTheme) {
      theme = initialTheme;
      params = asSortingParams(incoming);

      const { stage, canvas: stageCanvas, hud } = createStage(
        CANVAS_HEIGHT,
        "Bars being sorted step by step",
      );
      canvas = stageCanvas;

      const leftCluster = hud.addChipCluster("top-left");
      swapsChip = hud.addChip(leftCluster, "Swaps");

      const rightCluster = hud.addChipCluster("top-right");
      const comparisonsChip = hud.addChip(rightCluster, "Compared");
      comparisonsEl = comparisonsChip.root.querySelector(".fw-hud-value") as HTMLElement;
      comparisonsEl.classList.add("ll-readout", "fw-hero");
      comparisonsEl.setAttribute("role", "status");
      comparisonsEl.setAttribute("aria-live", "polite");

      const toolbar = hud.addToolbar();
      playButton = iconButton("Play sorting", PLAY_ICON, () => {
        if (finished) rebuild();
        running = !running;
        syncPlayButton();
      });
      const shuffleButton = iconButton("Shuffle array", SHUFFLE_ICON, () => {
        shuffleSeed = (shuffleSeed * 7 + 3) % 1000;
        rebuild();
        running = true;
        syncPlayButton();
      });
      toolbar.append(playButton, shuffleButton);

      algorithmSegment = segmentedControl(
        "Algorithm",
        [
          { label: "Bubble", value: "bubble" },
          { label: "Insertion", value: "insertion" },
          { label: "Selection", value: "selection" },
          { label: "Quick", value: "quick" },
        ],
        params.algorithm,
        (v) => {
          params = { ...params, algorithm: v as SortingParams["algorithm"] };
          rebuild();
          running = true;
          syncPlayButton();
        },
      );
      sizeCard = parameterCard(
        "Array size",
        8,
        60,
        1,
        params.arraySize,
        (v) => String(Math.round(v)),
        (v) => {
          params = { ...params, arraySize: Math.round(v) };
          rebuild();
        },
      );
      speedCard = parameterCard(
        "Speed",
        0.25,
        4,
        0.25,
        params.speed,
        (v) => `${v.toFixed(2)}×`,
        (v) => {
          params = { ...params, speed: v };
        },
      );

      container.append(
        stage,
        parameterGrid(algorithmSegment.root, sizeCard.root, speedCard.root),
      );

      const width = Math.max(320, container.clientWidth || 640);
      canvas.width = width * devicePixelRatio;
      canvas.style.width = "100%";
      context = canvas.getContext("2d");
      context?.scale(devicePixelRatio, devicePixelRatio);

      rebuild();
      running = true;
      syncPlayButton();
      lastFrame = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    update(incoming) {
      applyParams(asSortingParams(incoming));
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
