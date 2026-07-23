import { widgetRegistry } from "../widgets/registry.js";
import type { WidgetModule } from "../widgets/types.js";
import type { Theme, WidgetSpec, WidgetType } from "../shared/spec.js";
import { surfaceStyles } from "./styles.js";

export interface SurfaceCallbacks {
  onDismiss(type: WidgetType): void;
}

const DISMISS_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="m12.7 12 6.6 6.6-.7.7-6.6-6.6-6.6 6.6-.7-.7 6.6-6.6-6.6-6.6.7-.7 6.6 6.6 6.6-6.6.7.7-6.6 6.6Z"/></svg>`;

export class WidgetSurface {
  readonly host: HTMLElement;
  private readonly reveal: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly captionEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private widget: WidgetModule | null = null;
  private currentType: WidgetType | null = null;
  private theme: Theme;

  constructor(theme: Theme, private readonly callbacks: SurfaceCallbacks) {
    this.theme = theme;
    this.host = document.createElement("div");
    this.host.id = "fourthwall-host";
    const root = this.host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = surfaceStyles;
    root.appendChild(style);

    this.reveal = document.createElement("div");
    this.reveal.className = "reveal";
    const inner = document.createElement("div");
    inner.className = "reveal-inner";

    this.panel = document.createElement("section");
    this.panel.className = "panel";
    this.panel.dataset.theme = theme;
    this.panel.setAttribute("aria-label", "Interactive learning widget");

    const head = document.createElement("header");
    head.className = "head";
    const pulse = document.createElement("span");
    pulse.className = "pulse-wrap";
    pulse.setAttribute("aria-hidden", "true");
    const pulseDot = document.createElement("span");
    pulseDot.className = "pulse";
    const pulseRing = document.createElement("span");
    pulseRing.className = "pulse-ring";
    pulse.append(pulseRing, pulseDot);

    const titles = document.createElement("div");
    titles.className = "titles";
    this.titleEl = document.createElement("span");
    this.titleEl.className = "title";
    this.captionEl = document.createElement("span");
    this.captionEl.className = "caption";
    titles.append(this.titleEl, this.captionEl);

    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "dismiss";
    dismiss.setAttribute("aria-label", "Dismiss widget");
    dismiss.title = "Dismiss";
    dismiss.innerHTML = DISMISS_ICON;
    dismiss.addEventListener("click", () => this.dismiss());

    head.append(pulse, titles, dismiss);

    this.bodyEl = document.createElement("div");
    this.bodyEl.className = "body";

    this.panel.append(head, this.bodyEl);
    inner.appendChild(this.panel);
    this.reveal.appendChild(inner);
    root.appendChild(this.reveal);
  }

  get mountedType(): WidgetType | null {
    return this.currentType;
  }

  private setCaption(text: string): void {
    if (this.captionEl.textContent === text) return;
    if (!this.captionEl.textContent) {
      this.captionEl.textContent = text;
      return;
    }
    this.captionEl.classList.add("swap");
    window.setTimeout(() => {
      this.captionEl.textContent = text;
      this.captionEl.classList.remove("swap");
    }, 180);
  }

  show(spec: WidgetSpec): void {
    const factory = widgetRegistry[spec.widgetType];
    if (!factory) return;
    if (this.currentType === spec.widgetType && this.widget) {
      this.setCaption(spec.concept);
      this.widget.update(spec.params);
      return;
    }
    const isSwap = this.widget !== null;
    this.widget?.destroy();
    this.bodyEl.replaceChildren();
    this.widget = factory();
    this.currentType = spec.widgetType;
    this.titleEl.textContent = this.widget.title;
    this.captionEl.textContent = spec.concept;
    this.widget.mount(this.bodyEl, spec.params, this.theme);
    this.reveal.classList.remove("closing");
    if (isSwap) {
      this.reveal.classList.remove("open");
      void this.reveal.offsetHeight;
    }
    requestAnimationFrame(() => this.reveal.classList.add("open"));
  }

  update(spec: WidgetSpec): void {
    if (this.currentType !== spec.widgetType) {
      this.show(spec);
      return;
    }
    this.setCaption(spec.concept);
    this.widget?.update(spec.params);
  }

  setTheme(theme: Theme): void {
    if (theme === this.theme) return;
    this.theme = theme;
    this.panel.dataset.theme = theme;
    this.widget?.setTheme(theme);
  }

  setVisible(visible: boolean): void {
    this.host.style.display = visible ? "block" : "none";
  }

  private dismiss(): void {
    const type = this.currentType;
    this.reveal.classList.remove("open");
    this.reveal.classList.add("closing");
    window.setTimeout(() => {
      this.reveal.classList.remove("closing");
      this.teardownWidget();
      if (type) this.callbacks.onDismiss(type);
    }, 320);
  }

  private teardownWidget(): void {
    this.widget?.destroy();
    this.widget = null;
    this.currentType = null;
    this.bodyEl.replaceChildren();
  }

  destroy(): void {
    this.teardownWidget();
    this.host.remove();
  }
}
