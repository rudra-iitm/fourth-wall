import type { Artifact, ArtifactPatch } from "../shared/artifact";
import type { Theme } from "../shared/protocol";

export type RuntimeEvent =
  | { type: "ready" }
  | { type: "height"; px: number }
  | { type: "error"; message: string }
  | { type: "open-url"; url: string }
  | { type: "log"; level: "log" | "warn" | "error"; message: string };

export interface RuntimeContext {
  container: HTMLElement;
  theme: Theme;
  emit: (event: RuntimeEvent) => void;
  signal: AbortSignal;
}

export interface RuntimeHandle {
  readonly runtimeId: string;
  update(artifact: Artifact): Promise<void>;
  applyPatch(patch: ArtifactPatch): Promise<void>;
  setTheme(theme: Theme): void;
  dispose(): void;
}

export interface Runtime {
  readonly id: string;
  readonly label: string;
  readonly kinds: readonly string[];
  isAvailable(): boolean;
  canRender(artifact: Artifact): boolean;
  mount(artifact: Artifact, ctx: RuntimeContext): Promise<RuntimeHandle>;
}
