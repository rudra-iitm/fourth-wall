import {
  isSandboxMessage,
  type DemoId,
  type HostToSandbox,
  type RuntimeRequest,
  type RuntimeResponse,
  type Theme,
  type VideoContext,
} from "../shared/protocol";
import { panelStyles } from "./styles";

const SANDBOX_PAGE = "sandbox.html";
const MIN_HEIGHT = 260;
const MAX_HEIGHT = 640;

const EXTENSION_ORIGIN = new URL(chrome.runtime.getURL(SANDBOX_PAGE)).origin;

export interface PanelCallbacks {
  onCollapseChange: (collapsed: boolean) => void;
  onOpenUrl: (url: string) => void;
}

export class PreviewPanel {
  readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private readonly iframe: HTMLIFrameElement;
  private readonly card: HTMLElement;
  private readonly body: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly nonce = crypto.randomUUID();

  private theme: Theme;
  private video: VideoContext;
  private collapsed: boolean;
  private demo: DemoId;
  private ready = false;
  private frameLoaded = false;
  private disposed = false;

  private readonly io: IntersectionObserver;
  private readonly onMessage = (event: MessageEvent) => this.handleMessage(event);

  constructor(
    theme: Theme,
    video: VideoContext,
    collapsed: boolean,
    demo: DemoId,
    private readonly callbacks: PanelCallbacks,
  ) {
    this.theme = theme;
    this.video = video;
    this.collapsed = collapsed;
    this.demo = demo;

    this.host = document.createElement("div");
    this.host.id = "fw-yt-preview-host";
    this.host.style.cssText = "all: initial; display: block;";

    this.root = this.host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = panelStyles;
    this.root.appendChild(style);

    this.card = document.createElement("section");
    this.card.className = "card";
    this.card.dataset.theme = theme;
    this.card.dataset.collapsed = String(collapsed);
    this.card.setAttribute("aria-label", "Interactive preview");

    this.card.appendChild(this.buildHeader());

    this.body = document.createElement("div");
    this.body.className = "body";

    this.statusEl = document.createElement("div");
    this.statusEl.className = "status";
    this.statusEl.appendChild(this.buildSkeleton());

    this.iframe = document.createElement("iframe");
    this.iframe.className = "frame";
    this.iframe.title = "Interactive preview";
    this.iframe.setAttribute("loading", "lazy");
    this.iframe.setAttribute("sandbox", "allow-scripts allow-same-origin");
    this.iframe.setAttribute("referrerpolicy", "no-referrer");

    this.body.append(this.iframe, this.statusEl);
    this.card.appendChild(this.body);
    this.root.appendChild(this.card);

    window.addEventListener("message", this.onMessage);

    this.io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            this.loadFrame();
            this.io.disconnect();
            break;
          }
        }
      },
      { rootMargin: "600px 0px" },
    );
    this.io.observe(this.host);
  }


  private buildHeader(): HTMLElement {
    const header = document.createElement("header");
    header.className = "header";

    const brand = document.createElement("div");
    brand.className = "brand";
    brand.innerHTML = `
      <span class="dot" aria-hidden="true"></span>
      <span class="titles">
        <span class="title">Interactive Preview</span>
        <span class="subtitle">Live demo · runs in-page</span>
      </span>`;

    const actions = document.createElement("div");
    actions.className = "actions";

    const reload = this.iconButton("Reload preview", "reload", () => this.reload());
    const collapse = this.iconButton(
      this.collapsed ? "Expand preview" : "Collapse preview",
      this.collapsed ? "expand" : "collapse",
      () => this.toggleCollapsed(),
    );
    collapse.dataset.role = "collapse";

    actions.append(reload, collapse);
    header.append(brand, actions);
    return header;
  }

  private iconButton(label: string, icon: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "icon-btn";
    btn.setAttribute("aria-label", label);
    btn.title = label;
    btn.dataset.icon = icon;
    btn.innerHTML = ICONS[icon] ?? "";
    btn.addEventListener("click", onClick);
    return btn;
  }

  private buildSkeleton(): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "skeleton";
    wrap.setAttribute("role", "status");
    wrap.setAttribute("aria-live", "polite");
    wrap.setAttribute("aria-label", "Loading preview");
    wrap.innerHTML = `
      <div class="sk-line w60"></div>
      <div class="sk-line w90"></div>
      <div class="sk-block"></div>
      <div class="sk-row">
        <div class="sk-pill"></div>
        <div class="sk-pill"></div>
        <div class="sk-pill"></div>
      </div>`;
    return wrap;
  }

  private showError(message: string): void {
    this.ready = false;
    this.statusEl.dataset.state = "error";
    this.statusEl.replaceChildren();
    const box = document.createElement("div");
    box.className = "error";
    box.setAttribute("role", "alert");
    box.innerHTML = `
      <div class="error-icon" aria-hidden="true">${ICONS.warn}</div>
      <p class="error-msg"></p>
      <button type="button" class="retry">Reload preview</button>`;
    box.querySelector<HTMLElement>(".error-msg")!.textContent = message;
    box.querySelector<HTMLButtonElement>(".retry")!.addEventListener("click", () =>
      this.reload(),
    );
    this.statusEl.appendChild(box);
    this.statusEl.classList.remove("hidden");
  }


  private loadFrame(): void {
    if (this.frameLoaded || this.disposed) return;
    this.frameLoaded = true;
    this.statusEl.dataset.state = "loading";
    const watchdog = window.setTimeout(() => {
      if (!this.ready && !this.disposed) {
        this.showError("The preview took too long to load.");
      }
    }, 8000);
    this.iframe.addEventListener(
      "load",
      () => {
        window.clearTimeout(watchdog);
      },
      { once: true },
    );
    this.iframe.src = chrome.runtime.getURL(SANDBOX_PAGE);
  }

  private post(message: HostToSandbox): void {
    this.iframe.contentWindow?.postMessage(message, EXTENSION_ORIGIN);
  }

  private handleMessage(event: MessageEvent): void {
    if (event.origin !== EXTENSION_ORIGIN) return;
    if (event.source !== this.iframe.contentWindow) return;
    const data: unknown = event.data;
    if (!isSandboxMessage(data)) return;
    // `ready` is the pre-handshake message and carries no nonce; every other
    // message must echo the nonce we handed the sandbox in host/init.
    if (data.type !== "sandbox/ready" && data.nonce !== this.nonce) return;

    switch (data.type) {
      case "sandbox/ready":
        this.ready = true;
        this.statusEl.classList.add("hidden");
        this.statusEl.dataset.state = "ready";
        this.post({
          type: "host/init",
          nonce: this.nonce,
          theme: this.theme,
          video: this.video,
        });
        void this.loadArtifact();
        break;
      case "sandbox/height": {
        const h = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.round(data.height)));
        this.body.style.setProperty("--frame-h", `${h}px`);
        break;
      }
      case "sandbox/error":
        this.showError(data.message || "Something went wrong in the preview.");
        break;
      case "sandbox/open-url":
        this.callbacks.onOpenUrl(data.url);
        break;
    }
  }


  setTheme(theme: Theme): void {
    if (theme === this.theme) return;
    this.theme = theme;
    this.card.dataset.theme = theme;
    if (this.ready) this.post({ type: "host/theme", theme });
  }

  setVideo(video: VideoContext): void {
    this.video = video;
    if (this.ready) this.post({ type: "host/video", video });
  }

  setDemo(demo: DemoId): void {
    if (demo === this.demo) return;
    this.demo = demo;
    if (this.ready) void this.loadArtifact();
  }

  private async loadArtifact(): Promise<void> {
    try {
      const request: RuntimeRequest = {
        type: "artifact/get",
        demo: this.demo,
        video: this.video,
      };
      const response = (await chrome.runtime.sendMessage(request)) as RuntimeResponse | undefined;
      if (response?.type === "artifact/value" && !this.disposed) {
        this.post({ type: "host/artifact", nonce: this.nonce, artifact: response.artifact });
      }
    } catch {
      /* background unavailable (e.g. worker asleep) — the sandbox stays idle */
    }
  }

  toggleCollapsed(): void {
    this.setCollapsed(!this.collapsed);
    this.callbacks.onCollapseChange(this.collapsed);
  }

  setCollapsed(collapsed: boolean): void {
    if (collapsed === this.collapsed) return;
    this.collapsed = collapsed;
    this.card.dataset.collapsed = String(collapsed);
    const btn = this.root.querySelector<HTMLButtonElement>('[data-role="collapse"]');
    if (btn) {
      btn.dataset.icon = collapsed ? "expand" : "collapse";
      btn.innerHTML = ICONS[collapsed ? "expand" : "collapse"] ?? "";
      const label = collapsed ? "Expand preview" : "Collapse preview";
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }
  }

  reload(): void {
    this.ready = false;
    this.frameLoaded = false;
    this.statusEl.dataset.state = "loading";
    this.statusEl.classList.remove("hidden");
    this.statusEl.replaceChildren(this.buildSkeleton());
    this.iframe.src = "about:blank";
    requestAnimationFrame(() => this.loadFrame());
  }

  destroy(): void {
    this.disposed = true;
    window.removeEventListener("message", this.onMessage);
    this.io.disconnect();
    this.iframe.src = "about:blank";
    this.host.remove();
  }
}

const ICONS: Record<string, string> = {
  reload: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.5 2.5V5H11"/></svg>`,
  collapse: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l4-4 4 4"/></svg>`,
  expand: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>`,
  warn: `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>`,
};
