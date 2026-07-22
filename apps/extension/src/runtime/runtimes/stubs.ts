import type { Runtime, RuntimeHandle } from "../types";
import type { Artifact } from "../../shared/artifact";

function unavailable(id: string): never {
  throw new Error(`Runtime "${id}" is not enabled in this build.`);
}

export const esmRuntime: Runtime = {
  id: "esm-sucrase",
  label: "ESM / React (sucrase, offline)",
  kinds: ["esm", "sandpack"],
  isAvailable: () => false,
  canRender: (a: Artifact) => Boolean(a.files[a.entry]),
  async mount(): Promise<RuntimeHandle> {
    return unavailable("esm-sucrase");
  },
};

export const sandpackRuntime: Runtime = {
  id: "sandpack",
  label: "Sandpack (self-hosted bundler)",
  kinds: ["sandpack"],
  isAvailable: () => false,
  canRender: () => true,
  async mount(): Promise<RuntimeHandle> {
    return unavailable("sandpack");
  },
};

export const webContainerRuntime: Runtime = {
  id: "webcontainer",
  label: "WebContainer (Node in-browser)",
  kinds: ["webcontainer"],
  isAvailable: () => false,
  canRender: () => true,
  async mount(): Promise<RuntimeHandle> {
    return unavailable("webcontainer");
  },
};
