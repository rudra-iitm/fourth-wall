import type { Artifact, ArtifactPatch } from "./artifact";

export type Theme = "light" | "dark";

export interface VideoContext {
  videoId: string | null;
  title: string | null;
  channel: string | null;
  url: string;
}

export type DemoId = "studio-html" | "showcase-tree";

export type HostToSandbox =
  | { type: "host/init"; nonce: string; theme: Theme; video: VideoContext }
  | { type: "host/theme"; theme: Theme }
  | { type: "host/video"; video: VideoContext }
  | { type: "host/artifact"; nonce: string; artifact: unknown }
  | { type: "host/artifact-patch"; nonce: string; patch: ArtifactPatch }
  | { type: "host/reload" };

export type SandboxToHost =
  | { type: "sandbox/ready" }
  | { type: "sandbox/height"; nonce: string; height: number }
  | { type: "sandbox/error"; nonce: string; message: string }
  | { type: "sandbox/open-url"; nonce: string; url: string };

export interface Settings {
  enabled: boolean;
  collapsed: boolean;
  demo: DemoId;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  collapsed: false,
  demo: "studio-html",
};

export type RuntimeRequest =
  | { type: "settings/get" }
  | { type: "settings/set"; patch: Partial<Settings> }
  | { type: "artifact/get"; demo: DemoId; video: VideoContext | null };

export type RuntimeResponse =
  | { type: "settings/value"; settings: Settings }
  | { type: "artifact/value"; artifact: Artifact }
  | { type: "error"; message: string };

export const SETTINGS_KEY = "fw.settings";

export function isSandboxMessage(value: unknown): value is SandboxToHost {
  if (typeof value !== "object" || value === null) return false;
  const type = (value as { type?: unknown }).type;
  return (
    type === "sandbox/ready" ||
    type === "sandbox/height" ||
    type === "sandbox/error" ||
    type === "sandbox/open-url"
  );
}

export function isHostMessage(value: unknown): value is HostToSandbox {
  if (typeof value !== "object" || value === null) return false;
  const type = (value as { type?: unknown }).type;
  return (
    type === "host/init" ||
    type === "host/theme" ||
    type === "host/video" ||
    type === "host/artifact" ||
    type === "host/artifact-patch" ||
    type === "host/reload"
  );
}
