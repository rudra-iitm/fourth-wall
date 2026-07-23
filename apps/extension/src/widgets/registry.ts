import type { WidgetType } from "../shared/spec.js";
import { createFlexboxWidget } from "./flexbox.js";
import { createNeuralnetWidget } from "./neuralnet.js";
import { createPendulumWidget } from "./pendulum.js";
import type { WidgetFactory } from "./types.js";

export const widgetRegistry: Record<WidgetType, WidgetFactory> = {
  pendulum: createPendulumWidget,
  flexbox: createFlexboxWidget,
  neuralnet: createNeuralnetWidget,
};
