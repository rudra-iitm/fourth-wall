import type { DetectionConfig, WidgetSpec, WidgetType } from "./spec.js";

export interface CaptionTrackInfo {
  baseUrl: string;
  languageCode: string;
  kind: string;
}

export interface CaptionSnapshot {
  videoId: string | null;
  tracks: CaptionTrackInfo[];
}

export type WorkerRequest =
  | {
      type: "detect";
      videoId: string;
      segmentIndex: number;
      windowText: string;
      title?: string;
    }
  | { type: "config" }
  | { type: "captions" }
  | { type: "telemetry"; event: string; widgetType?: WidgetType };

export type WorkerResponse =
  | { type: "detection"; spec: WidgetSpec | null; cached: boolean }
  | { type: "config"; config: DetectionConfig }
  | { type: "captions"; snapshot: CaptionSnapshot }
  | { type: "ack" }
  | { type: "error"; message: string };
