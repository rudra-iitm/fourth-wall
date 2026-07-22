import type { ArtifactFile, ArtifactPatch, ArtifactPermissions } from "../shared/artifact";
import type { Theme } from "../shared/protocol";
import type { RuntimeEvent } from "./types";

export interface ExecutorMount {
  type: "exec/mount";
  instanceId: string;
  kind: string;
  entry: string;
  files: Record<string, ArtifactFile>;
  importMap?: Record<string, string>;
  permissions: ArtifactPermissions;
  theme: Theme;
}

export interface ExecutorPatch {
  type: "exec/patch";
  instanceId: string;
  patch: ArtifactPatch;
}

export interface ExecutorTheme {
  type: "exec/theme";
  instanceId: string;
  theme: Theme;
}

export interface ExecutorDispose {
  type: "exec/dispose";
  instanceId: string;
}

export type HostToExecutor =
  | ExecutorMount
  | ExecutorPatch
  | ExecutorTheme
  | ExecutorDispose;

export interface ExecutorReady {
  type: "exec/ready";
}

export interface ExecutorInstanceEvent {
  type: "exec/event";
  instanceId: string;
  event: RuntimeEvent;
}

export type ExecutorToHost = ExecutorReady | ExecutorInstanceEvent;

export function isHostToExecutor(v: unknown): v is HostToExecutor {
  if (typeof v !== "object" || v === null) return false;
  const t = (v as { type?: unknown }).type;
  return (
    t === "exec/mount" || t === "exec/patch" || t === "exec/theme" || t === "exec/dispose"
  );
}

export function isExecutorToHost(v: unknown): v is ExecutorToHost {
  if (typeof v !== "object" || v === null) return false;
  const t = (v as { type?: unknown }).type;
  return t === "exec/ready" || t === "exec/event";
}
