
import {
  isHostMessage,
  type HostToSandbox,
  type SandboxToHost,
  type Theme,
  type VideoContext,
} from "../shared/protocol";
import type { ArtifactPatch } from "../shared/artifact";

export interface HostState {
  theme: Theme;
  video: VideoContext | null;
  initialized: boolean;
  artifactRaw: unknown | null;
  artifactSeq: number;
  epoch: number;
}

export type PatchListener = (patch: ArtifactPatch) => void;

class HostBridge {
  private nonce: string | null = null;
  private parentOrigin: string | null = null;
  private state: HostState = {
    theme: "light",
    video: null,
    initialized: false,
    artifactRaw: null,
    artifactSeq: 0,
    epoch: 0,
  };
  private readonly subscribers = new Set<() => void>();
  private readonly patchListeners = new Set<PatchListener>();

  constructor() {
    window.addEventListener("message", this.onMessage);
  }

  private onMessage = (event: MessageEvent): void => {
    if (event.source !== window.parent) return;
    const data: unknown = event.data;
    if (!isHostMessage(data)) return;

    if (data.type === "host/init") {
      this.nonce = data.nonce;
      this.parentOrigin = event.origin;
      this.setState({
        theme: data.theme,
        video: data.video,
        initialized: true,
      });
      return;
    }

    if (!this.parentOrigin || event.origin !== this.parentOrigin) return;

    this.applyHostMessage(data);
  };

  private applyHostMessage(data: HostToSandbox): void {
    switch (data.type) {
      case "host/theme":
        this.setState({ theme: data.theme });
        break;
      case "host/video":
        this.setState({ video: data.video });
        break;
      case "host/artifact":
        this.setState({
          artifactRaw: data.artifact,
          artifactSeq: this.state.artifactSeq + 1,
        });
        break;
      case "host/artifact-patch":
        for (const listener of this.patchListeners) listener(data.patch);
        break;
      case "host/reload":
        this.setState({ epoch: this.state.epoch + 1 });
        break;
      case "host/init":
        break;
    }
  }

  onPatch(listener: PatchListener): () => void {
    this.patchListeners.add(listener);
    return () => this.patchListeners.delete(listener);
  }

  private setState(patch: Partial<HostState>): void {
    this.state = { ...this.state, ...patch };
    for (const notify of this.subscribers) notify();
  }


  subscribe = (cb: () => void): (() => void) => {
    this.subscribers.add(cb);
    return () => this.subscribers.delete(cb);
  };

  getSnapshot = (): HostState => this.state;


  announceReady(): void {
    const msg: SandboxToHost = { type: "sandbox/ready" };
    window.parent.postMessage(msg, "*");
  }

  reportHeight(height: number): void {
    if (!this.nonce || !this.parentOrigin) return;
    window.parent.postMessage(
      { type: "sandbox/height", nonce: this.nonce, height } satisfies SandboxToHost,
      this.parentOrigin,
    );
  }

  reportError(message: string): void {
    if (!this.nonce || !this.parentOrigin) return;
    window.parent.postMessage(
      { type: "sandbox/error", nonce: this.nonce, message } satisfies SandboxToHost,
      this.parentOrigin,
    );
  }

  openUrl(url: string): void {
    if (!this.nonce || !this.parentOrigin) return;
    window.parent.postMessage(
      { type: "sandbox/open-url", nonce: this.nonce, url } satisfies SandboxToHost,
      this.parentOrigin,
    );
  }
}

export const bridge = new HostBridge();
