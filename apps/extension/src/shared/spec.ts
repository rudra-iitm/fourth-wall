export type Theme = "dark" | "light";

export const widgetTypes = [
  "pendulum",
  "flexbox",
  "neuralnet",
  "pulley",
  "projectile",
  "waves",
  "spring",
  "sorting",
  "derivative",
] as const;

export type WidgetType = (typeof widgetTypes)[number];

export interface PendulumParams {
  lengthMeters: number;
  massKg: number;
  gravity: number;
  damping: number;
  initialAngleDeg: number;
}

export interface FlexboxParams {
  flexDirection: "row" | "row-reverse" | "column" | "column-reverse";
  justifyContent:
    | "flex-start"
    | "flex-end"
    | "center"
    | "space-between"
    | "space-around"
    | "space-evenly";
  alignItems: "stretch" | "flex-start" | "flex-end" | "center" | "baseline";
  flexWrap: "nowrap" | "wrap" | "wrap-reverse";
  gap: number;
  itemCount: number;
}

export interface NeuralnetParams {
  dataset: "xor" | "circles" | "moons";
  hiddenNeurons: number;
  learningRate: number;
  activation: "tanh" | "relu" | "sigmoid";
}

export interface PulleyParams {
  massLeftKg: number;
  massRightKg: number;
  gravity: number;
}

export interface ProjectileParams {
  speed: number;
  angleDeg: number;
  gravity: number;
}

export interface WavesParams {
  amplitude: number;
  wavelength: number;
  frequency: number;
  mode: "single" | "interference" | "standing";
}

export interface SpringParams {
  springConstant: number;
  massKg: number;
  damping: number;
  amplitude: number;
}

export interface SortingParams {
  algorithm: "bubble" | "insertion" | "selection" | "quick";
  arraySize: number;
  speed: number;
}

export interface DerivativeParams {
  functionType: "sine" | "parabola" | "cubic" | "exponential";
  pointX: number;
  secantWidth: number;
}

export type WidgetParams =
  | PendulumParams
  | FlexboxParams
  | NeuralnetParams
  | PulleyParams
  | ProjectileParams
  | WavesParams
  | SpringParams
  | SortingParams
  | DerivativeParams;

export interface WidgetSpec {
  concept: string;
  confidence: number;
  widgetType: WidgetType;
  params: WidgetParams;
  segmentStart: number;
  segmentEnd: number;
}

export interface DetectionConfig {
  minConfidence: number;
  dwellSeconds: number;
  segmentSeconds: number;
  consistencyWindows: number;
}

export const FALLBACK_CONFIG: DetectionConfig = {
  minConfidence: 0.7,
  dwellSeconds: 20,
  segmentSeconds: 15,
  consistencyWindows: 2,
};

export function isWidgetSpec(value: unknown): value is WidgetSpec {
  if (typeof value !== "object" || value === null) return false;
  const spec = value as Partial<WidgetSpec>;
  return (
    typeof spec.concept === "string" &&
    typeof spec.confidence === "number" &&
    widgetTypes.includes(spec.widgetType as WidgetType) &&
    typeof spec.params === "object" &&
    spec.params !== null
  );
}
