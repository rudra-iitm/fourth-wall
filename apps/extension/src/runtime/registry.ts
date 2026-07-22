import type { Artifact } from "../shared/artifact";
import type { Runtime } from "./types";

export interface RuntimeSelection {
  runtime: Runtime;
  reason: string;
  available: boolean;
}

export class RuntimeRegistry {
  private readonly runtimes: Runtime[] = [];

  register(runtime: Runtime): this {
    if (this.runtimes.some((r) => r.id === runtime.id)) {
      throw new Error(`Runtime "${runtime.id}" already registered`);
    }
    this.runtimes.push(runtime);
    return this;
  }

  list(): readonly Runtime[] {
    return this.runtimes;
  }

  select(artifact: Artifact): RuntimeSelection | null {
    if (artifact.runtime) {
      const explicit = this.runtimes.find((r) => r.id === artifact.runtime);
      if (explicit) {
        return {
          runtime: explicit,
          reason: `explicit runtime "${artifact.runtime}"`,
          available: explicit.isAvailable(),
        };
      }
    }

    const matches = this.runtimes.filter(
      (r) => r.kinds.includes(artifact.kind) && r.canRender(artifact),
    );

    const available = matches.find((r) => r.isAvailable());
    if (available) {
      return { runtime: available, reason: `kind "${artifact.kind}"`, available: true };
    }
    if (matches[0]) {
      return {
        runtime: matches[0],
        reason: `kind "${artifact.kind}" (engine not enabled)`,
        available: false,
      };
    }
    return null;
  }
}
