import type { WidgetType } from "../shared/spec.js";
import { createDerivativeWidget } from "./derivative.js";
import { createFlexboxWidget } from "./flexbox.js";
import { createNeuralnetWidget } from "./neuralnet.js";
import { createPendulumWidget } from "./pendulum.js";
import { createProjectileWidget } from "./projectile.js";
import { createPulleyWidget } from "./pulley.js";
import { createSortingWidget } from "./sorting.js";
import { createSpringWidget } from "./spring.js";
import { createWavesWidget } from "./waves.js";
import type { WidgetFactory } from "./types.js";

export const widgetRegistry: Record<WidgetType, WidgetFactory> = {
  pendulum: createPendulumWidget,
  flexbox: createFlexboxWidget,
  neuralnet: createNeuralnetWidget,
  pulley: createPulleyWidget,
  projectile: createProjectileWidget,
  waves: createWavesWidget,
  spring: createSpringWidget,
  sorting: createSortingWidget,
  derivative: createDerivativeWidget,
};
