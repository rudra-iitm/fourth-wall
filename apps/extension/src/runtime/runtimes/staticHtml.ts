import type { Artifact, ArtifactPatch } from "../../shared/artifact";
import type { Theme } from "../../shared/protocol";
import { isExecutorToHost, type HostToExecutor } from "../executorProtocol";
import type { Runtime, RuntimeContext, RuntimeHandle } from "../types";

const EXECUTOR_URL = new URL("executor.html", document.baseURI).href;

export const staticHtmlRuntime: Runtime = {
  id: "static-html",
  label: "Static HTML (sandbox-page isolated)",
  kinds: ["html", "static"],
  isAvailable: () => true,
  canRender: (a) => Boolean(a.files[a.entry]),
  async mount(artifact, ctx) {
    return new StaticHtmlHandle(artifact, ctx);
  },
};

class StaticHtmlHandle implements RuntimeHandle {
  readonly runtimeId = "static-html";
  private readonly instanceId = crypto.randomUUID();
  private readonly iframe: HTMLIFrameElement;
  private ready = false;
  private readonly queue: HostToExecutor[] = [];
  private artifact: Artifact;
  private readonly onMessage = (e: MessageEvent) => this.handleMessage(e);

  constructor(
    artifact: Artifact,
    private readonly ctx: RuntimeContext,
  ) {
    this.artifact = artifact;
    this.iframe = document.createElement("iframe");
    this.iframe.title = "Preview runtime";
    this.iframe.setAttribute("referrerpolicy", "no-referrer");
    this.iframe.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;";
    window.addEventListener("message", this.onMessage);
    ctx.signal.addEventListener("abort", () => this.dispose(), { once: true });
    this.iframe.src = EXECUTOR_URL;
    ctx.container.appendChild(this.iframe);
  }

  private handleMessage(e: MessageEvent): void {
    if (e.source !== this.iframe.contentWindow) return;
    if (!isExecutorToHost(e.data)) return;
    const msg = e.data;
    if (msg.type === "exec/ready") {
      this.ready = true;
      this.post(this.mountMessage());
      for (const queued of this.queue.splice(0)) this.post(queued);
    } else if (msg.type === "exec/event" && msg.instanceId === this.instanceId) {
      this.ctx.emit(msg.event);
    }
  }

  private mountMessage(): HostToExecutor {
    return {
      type: "exec/mount",
      instanceId: this.instanceId,
      kind: this.artifact.kind,
      entry: this.artifact.entry,
      files: this.artifact.files,
      importMap: this.artifact.importMap,
      permissions: this.artifact.permissions ?? {},
      theme: this.ctx.theme,
    };
  }

  private post(msg: HostToExecutor): void {
    if (!this.ready) {
      this.queue.push(msg);
      return;
    }
    this.iframe.contentWindow?.postMessage(msg, "*");
  }

  async update(artifact: Artifact): Promise<void> {
    this.artifact = artifact;
    this.post(this.mountMessage());
  }

  async applyPatch(patch: ArtifactPatch): Promise<void> {
    this.post({ type: "exec/patch", instanceId: this.instanceId, patch });
  }

  setTheme(theme: Theme): void {
    this.post({ type: "exec/theme", instanceId: this.instanceId, theme });
  }

  dispose(): void {
    window.removeEventListener("message", this.onMessage);
    if (this.ready) this.post({ type: "exec/dispose", instanceId: this.instanceId });
    this.iframe.remove();
  }
}
