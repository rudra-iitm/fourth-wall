import { PreviewPanel } from "./panel";
import { getSettings, onSettingsChanged } from "../shared/settings";
import { DEFAULT_SETTINGS, type Settings } from "../shared/protocol";
import {
  currentTheme,
  getSecondaryInner,
  getWatchFlexy,
  isImmersive,
  isWatchUrl,
  onSpaNavigation,
  readVideoContext,
} from "../shared/youtube";

export class InjectionController {
  private settings: Settings = DEFAULT_SETTINGS;
  private panel: PreviewPanel | null = null;

  private mountObserver: MutationObserver | null = null;
  private themeObserver: MutationObserver | null = null;
  private immersiveObserver: MutationObserver | null = null;
  private readonly disposers: Array<() => void> = [];
  private rafId = 0;

  async start(): Promise<void> {
    this.settings = await getSettings();

    this.disposers.push(onSpaNavigation(() => this.scheduleSync()));
    this.disposers.push(
      onSettingsChanged((next) => {
        this.settings = next;
        this.panel?.setCollapsed(next.collapsed);
        this.panel?.setDemo(next.demo);
        this.syncRoute();
      }),
    );

    this.attachThemeObserver();

    const onFullscreen = () => this.updateVisibility();
    document.addEventListener("fullscreenchange", onFullscreen);
    this.disposers.push(() =>
      document.removeEventListener("fullscreenchange", onFullscreen),
    );

    this.syncRoute();
  }

  private scheduleSync(): void {
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => this.syncRoute());
  }

  private syncRoute(): void {
    if (!this.settings.enabled || !isWatchUrl()) {
      this.teardownPanel();
      return;
    }
    this.mountWhenReady();
  }
  private mountWhenReady(): void {
    if (this.panel && this.panel.host.isConnected) {
      this.panel.setVideo(readVideoContext());
      this.updateVisibility();
      return;
    }

    const target = getSecondaryInner();
    if (target) {
      this.mount(target);
      return;
    }
    this.startMountObserver();
  }

  private startMountObserver(): void {
    if (this.mountObserver) return;
    this.mountObserver = new MutationObserver(() => {
      if (!isWatchUrl()) {
        this.stopMountObserver();
        return;
      }
      const target = getSecondaryInner();
      if (target) {
        this.stopMountObserver();
        this.mount(target);
      }
    });
    this.mountObserver.observe(document.body, { childList: true, subtree: true });
  }

  private stopMountObserver(): void {
    this.mountObserver?.disconnect();
    this.mountObserver = null;
  }

  private mount(target: HTMLElement): void {
    if (target.querySelector("#fw-yt-preview-host")) return;

    this.panel = new PreviewPanel(
      currentTheme(),
      readVideoContext(),
      this.settings.collapsed,
      this.settings.demo,
      {
        onCollapseChange: (collapsed) => {
          this.settings = { ...this.settings, collapsed };
          void chrome.storage.sync.set({
            "fw.settings": this.settings,
          });
        },
        onOpenUrl: (url) => this.openUrl(url),
      },
    );

    target.prepend(this.panel.host);
    this.attachImmersiveObserver();
    this.updateVisibility();
  }

  private teardownPanel(): void {
    this.stopMountObserver();
    this.immersiveObserver?.disconnect();
    this.immersiveObserver = null;
    this.panel?.destroy();
    this.panel = null;
  }
  private updateVisibility(): void {
    if (!this.panel) return;
    this.panel.host.style.display = isImmersive() ? "none" : "block";
  }

  private attachThemeObserver(): void {
    this.themeObserver = new MutationObserver(() => {
      this.panel?.setTheme(currentTheme());
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["dark"],
    });
    this.disposers.push(() => this.themeObserver?.disconnect());
  }

  private attachImmersiveObserver(): void {
    this.immersiveObserver?.disconnect();
    const flexy = getWatchFlexy();
    if (!flexy) return;
    this.immersiveObserver = new MutationObserver(() => this.updateVisibility());
    this.immersiveObserver.observe(flexy, {
      attributes: true,
      attributeFilter: ["theater", "fullscreen", "miniplayer-is-active"],
    });
  }

  private openUrl(url: string): void {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        window.open(parsed.href, "_blank", "noopener,noreferrer");
      }
    } catch {
      /* ignore malformed URLs */
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.teardownPanel();
    for (const dispose of this.disposers.splice(0)) dispose();
  }
}
