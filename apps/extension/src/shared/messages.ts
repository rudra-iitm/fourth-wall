import type { DetectionConfig, WidgetSpec, WidgetType } from "./spec.js";

export type WorkerRequest =
  | {
      type: "detect";
      videoId: string;
      segmentIndex: number;
      windowText: string;
      title?: string;
    }
  | { type: "config" }
  | { type: "telemetry"; event: string; widgetType?: WidgetType };

export type WorkerResponse =
  | { type: "detection"; spec: WidgetSpec | null; cached: boolean }
  | { type: "config"; config: DetectionConfig }
  | { type: "ack" }
  | { type: "error"; message: string };
