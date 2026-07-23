import { GoogleGenAI, Type } from "@google/genai";
import type { Classifier, ClassifierInput } from "./classifier.js";
import { rawDetectionSchema, type RawDetection } from "./schemas.js";

const systemInstruction = [
  "You watch a sliding window of an educational video transcript and decide whether an interactive widget would reinforce the concept the speaker is explaining right now.",
  "Available widgets:",
  "pendulum: a swinging pendulum simulator with length, mass, gravity, damping, starting angle. Choose it for pendulums, time period of a pendulum, simple harmonic motion demonstrated with a pendulum.",
  "flexbox: a CSS Flexbox playground with flex-direction, justify-content, align-items, flex-wrap, gap, item count. Choose it for CSS Flexbox layout topics.",
  "neuralnet: a small trainable neural network on a 2D toy dataset with hidden neuron count, learning rate, activation. Choose it for neural networks, perceptrons, gradient descent, backpropagation, decision boundaries, machine learning training.",
  "pulley: an Atwood machine with two masses hanging over a pulley, showing acceleration and rope tension. Choose it for pulleys, Atwood machines, tension problems, connected masses.",
  "projectile: a projectile launcher with speed, launch angle and gravity showing the trajectory, range and peak height. Choose it for projectile motion, trajectories, kinematics of launched or thrown objects.",
  "waves: a traveling wave visualizer with amplitude, wavelength, frequency and a mode for two-wave interference or standing waves. Choose it for waves, wavelength, frequency, superposition, interference, standing waves, sound waves.",
  "spring: a mass on a spring oscillator with spring constant, mass, damping and amplitude. Choose it for Hooke's law, springs, spring constant, mass-spring oscillation, elastic restoring force.",
  "sorting: a sorting algorithm visualizer animating bubble, insertion, selection or quick sort over an array of bars with comparison and swap counters. Choose it for sorting algorithms and their complexity.",
  "derivative: a calculus explorer that draws a function with a movable point, a secant line whose width shrinks toward the tangent, and the slope value. Choose it for derivatives, tangent lines, slopes of curves, limits defining the derivative, differentiation.",
  "If the window does not clearly teach one of these concepts, return widgetType none with low confidence.",
  "confidence is your certainty that the chosen widget matches the concept being actively taught in this window.",
  "When the speaker states concrete values (a length in meters, a mass, a launch angle, a learning rate, a specific css value), copy them into the matching params object so the widget opens mirroring the speaker's example. Leave params you are unsure about absent.",
  "concept is a short human-readable phrase naming the concept.",
].join("\n");

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    concept: { type: Type.STRING },
    confidence: { type: Type.NUMBER },
    widgetType: {
      type: Type.STRING,
      enum: [
        "pendulum",
        "flexbox",
        "neuralnet",
        "pulley",
        "projectile",
        "waves",
        "spring",
        "sorting",
        "derivative",
        "none",
      ],
    },
    pendulum: {
      type: Type.OBJECT,
      properties: {
        lengthMeters: { type: Type.NUMBER },
        massKg: { type: Type.NUMBER },
        gravity: { type: Type.NUMBER },
        damping: { type: Type.NUMBER },
        initialAngleDeg: { type: Type.NUMBER },
      },
    },
    flexbox: {
      type: Type.OBJECT,
      properties: {
        flexDirection: {
          type: Type.STRING,
          enum: ["row", "row-reverse", "column", "column-reverse"],
        },
        justifyContent: {
          type: Type.STRING,
          enum: [
            "flex-start",
            "flex-end",
            "center",
            "space-between",
            "space-around",
            "space-evenly",
          ],
        },
        alignItems: {
          type: Type.STRING,
          enum: ["stretch", "flex-start", "flex-end", "center", "baseline"],
        },
        flexWrap: { type: Type.STRING, enum: ["nowrap", "wrap", "wrap-reverse"] },
        gap: { type: Type.NUMBER },
        itemCount: { type: Type.INTEGER },
      },
    },
    neuralnet: {
      type: Type.OBJECT,
      properties: {
        dataset: { type: Type.STRING, enum: ["xor", "circles", "moons"] },
        hiddenNeurons: { type: Type.INTEGER },
        learningRate: { type: Type.NUMBER },
        activation: { type: Type.STRING, enum: ["tanh", "relu", "sigmoid"] },
      },
    },
    pulley: {
      type: Type.OBJECT,
      properties: {
        massLeftKg: { type: Type.NUMBER },
        massRightKg: { type: Type.NUMBER },
        gravity: { type: Type.NUMBER },
      },
    },
    projectile: {
      type: Type.OBJECT,
      properties: {
        speed: { type: Type.NUMBER },
        angleDeg: { type: Type.NUMBER },
        gravity: { type: Type.NUMBER },
      },
    },
    waves: {
      type: Type.OBJECT,
      properties: {
        amplitude: { type: Type.NUMBER },
        wavelength: { type: Type.NUMBER },
        frequency: { type: Type.NUMBER },
        mode: { type: Type.STRING, enum: ["single", "interference", "standing"] },
      },
    },
    spring: {
      type: Type.OBJECT,
      properties: {
        springConstant: { type: Type.NUMBER },
        massKg: { type: Type.NUMBER },
        damping: { type: Type.NUMBER },
        amplitude: { type: Type.NUMBER },
      },
    },
    sorting: {
      type: Type.OBJECT,
      properties: {
        algorithm: { type: Type.STRING, enum: ["bubble", "insertion", "selection", "quick"] },
        arraySize: { type: Type.INTEGER },
        speed: { type: Type.NUMBER },
      },
    },
    derivative: {
      type: Type.OBJECT,
      properties: {
        functionType: { type: Type.STRING, enum: ["sine", "parabola", "cubic", "exponential"] },
        pointX: { type: Type.NUMBER },
        secantWidth: { type: Type.NUMBER },
      },
    },
  },
  required: ["concept", "confidence", "widgetType"],
};

function userPrompt(input: ClassifierInput, repairNote?: string): string {
  const parts = [
    input.title ? `Video title: ${input.title}` : null,
    `Transcript window:\n${input.windowText}`,
    repairNote ?? null,
  ];
  return parts.filter(Boolean).join("\n\n");
}

export function createGeminiClassifier(
  apiKey: string,
  model: string,
  timeoutMs: number,
): Classifier {
  const client = new GoogleGenAI({ apiKey });

  async function callModel(input: ClassifierInput, repairNote?: string): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const result = await client.models.generateContent({
        model,
        contents: userPrompt(input, repairNote),
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema,
          temperature: 0,
          abortSignal: controller.signal,
        },
      });
      return JSON.parse(result.text ?? "");
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    name: "gemini",
    async classify(input: ClassifierInput): Promise<RawDetection | null> {
      const first = await callModel(input).catch(() => null);
      const parsedFirst = rawDetectionSchema.safeParse(first);
      if (parsedFirst.success) return parsedFirst.data;
      const second = await callModel(
        input,
        "Your previous reply was not valid against the schema. Reply again with a single JSON object exactly matching the schema.",
      ).catch(() => null);
      const parsedSecond = rawDetectionSchema.safeParse(second);
      return parsedSecond.success ? parsedSecond.data : null;
    },
  };
}
