export type Theme = "dark" | "light";

export type WidgetType = "pendulum" | "flexbox" | "neuralnet";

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

export type WidgetParams = PendulumParams | FlexboxParams | NeuralnetParams;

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
    (spec.widgetType === "pendulum" ||
      spec.widgetType === "flexbox" ||
      spec.widgetType === "neuralnet") &&
    typeof spec.params === "object" &&
    spec.params !== null
  );
}
