import type { Theme, WidgetParams, WidgetType } from "../shared/spec.js";

export interface WidgetModule {
  readonly id: WidgetType;
  readonly title: string;
  mount(container: HTMLElement, params: WidgetParams, theme: Theme): void;
  update(params: WidgetParams): void;
  setTheme(theme: Theme): void;
  destroy(): void;
}

export type WidgetFactory = () => WidgetModule;
