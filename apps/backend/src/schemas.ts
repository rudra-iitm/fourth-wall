import { z } from "zod";

export const widgetTypes = ["pendulum", "flexbox", "neuralnet"] as const;
export type WidgetType = (typeof widgetTypes)[number];

export const detectRequestSchema = z.object({
  videoId: z.string().min(3).max(32),
  segmentIndex: z.number().int().min(0).max(5000),
  windowText: z.string().min(12).max(8000),
  title: z.string().max(300).optional(),
});
export type DetectRequest = z.infer<typeof detectRequestSchema>;

export const pendulumParamsSchema = z.object({
  lengthMeters: z.number().min(0.1).max(5).catch(1).default(1),
  massKg: z.number().min(0.1).max(10).catch(1).default(1),
  gravity: z.number().min(1).max(25).catch(9.8).default(9.8),
  damping: z.number().min(0).max(1).catch(0.05).default(0.05),
  initialAngleDeg: z.number().min(5).max(75).catch(30).default(30),
});

export const flexboxParamsSchema = z.object({
  flexDirection: z
    .enum(["row", "row-reverse", "column", "column-reverse"])
    .catch("row")
    .default("row"),
  justifyContent: z
    .enum(["flex-start", "flex-end", "center", "space-between", "space-around", "space-evenly"])
    .catch("flex-start")
    .default("flex-start"),
  alignItems: z
    .enum(["stretch", "flex-start", "flex-end", "center", "baseline"])
    .catch("stretch")
    .default("stretch"),
  flexWrap: z.enum(["nowrap", "wrap", "wrap-reverse"]).catch("nowrap").default("nowrap"),
  gap: z.number().min(0).max(48).catch(8).default(8),
  itemCount: z.number().int().min(2).max(8).catch(4).default(4),
});

export const neuralnetParamsSchema = z.object({
  dataset: z.enum(["xor", "circles", "moons"]).catch("xor").default("xor"),
  hiddenNeurons: z.number().int().min(2).max(16).catch(6).default(6),
  learningRate: z.number().min(0.001).max(3).catch(0.5).default(0.5),
  activation: z.enum(["tanh", "relu", "sigmoid"]).catch("tanh").default("tanh"),
});

export type PendulumParams = z.infer<typeof pendulumParamsSchema>;
export type FlexboxParams = z.infer<typeof flexboxParamsSchema>;
export type NeuralnetParams = z.infer<typeof neuralnetParamsSchema>;
export type WidgetParams = PendulumParams | FlexboxParams | NeuralnetParams;

export const paramsSchemaByType = {
  pendulum: pendulumParamsSchema,
  flexbox: flexboxParamsSchema,
  neuralnet: neuralnetParamsSchema,
} as const;

export const rawDetectionSchema = z.object({
  concept: z.string().min(1).max(200),
  confidence: z.number().min(0).max(1),
  widgetType: z.enum(["pendulum", "flexbox", "neuralnet", "none"]),
  pendulum: pendulumParamsSchema.partial().optional(),
  flexbox: flexboxParamsSchema.partial().optional(),
  neuralnet: neuralnetParamsSchema.partial().optional(),
});
export type RawDetection = z.infer<typeof rawDetectionSchema>;

export const widgetSpecSchema = z.object({
  concept: z.string(),
  confidence: z.number().min(0).max(1),
  widgetType: z.enum(widgetTypes),
  params: z.union([pendulumParamsSchema, flexboxParamsSchema, neuralnetParamsSchema]),
  segmentStart: z.number(),
  segmentEnd: z.number(),
});
export type WidgetSpec = z.infer<typeof widgetSpecSchema>;

export const detectResponseSchema = z.object({
  spec: widgetSpecSchema.nullable(),
  cached: z.boolean(),
});
export type DetectResponse = z.infer<typeof detectResponseSchema>;

export const telemetryRequestSchema = z.object({
  event: z.enum(["materialize", "dismiss", "interact", "detect_empty"]),
  widgetType: z.enum(widgetTypes).optional(),
});
export type TelemetryRequest = z.infer<typeof telemetryRequestSchema>;

export function buildSpec(
  raw: RawDetection,
  segmentIndex: number,
  segmentSeconds: number,
): WidgetSpec | null {
  if (raw.widgetType === "none") return null;
  const schema = paramsSchemaByType[raw.widgetType];
  const params = schema.parse(raw[raw.widgetType] ?? {});
  return {
    concept: raw.concept,
    confidence: raw.confidence,
    widgetType: raw.widgetType,
    params,
    segmentStart: segmentIndex * segmentSeconds,
    segmentEnd: (segmentIndex + 1) * segmentSeconds,
  };
}
