import { RuntimeRegistry } from "./registry";
import { staticHtmlRuntime } from "./runtimes/staticHtml";
import { componentTreeRuntime } from "./runtimes/componentTree";
import { esmRuntime, sandpackRuntime, webContainerRuntime } from "./runtimes/stubs";

export function createRegistry(): RuntimeRegistry {
  return new RuntimeRegistry()
    .register(staticHtmlRuntime)
    .register(componentTreeRuntime)
    .register(esmRuntime)
    .register(sandpackRuntime)
    .register(webContainerRuntime);
}

export { RuntimeRegistry } from "./registry";
export type { RuntimeSelection } from "./registry";
export type { Runtime, RuntimeHandle, RuntimeContext, RuntimeEvent } from "./types";
