import type { Classifier, ClassifierInput } from "./classifier.js";
import type { RawDetection } from "./schemas.js";

const keywordSets: Array<{ type: "pendulum" | "flexbox" | "neuralnet"; words: RegExp[] }> = [
  {
    type: "pendulum",
    words: [/pendulum/, /oscillat/, /time period/, /simple harmonic/, /\bbob\b/, /period of/],
  },
  {
    type: "flexbox",
    words: [/flexbox/, /flex[- ]direction/, /justify[- ]content/, /align[- ]items/, /\bflex\b/],
  },
  {
    type: "neuralnet",
    words: [
      /neural network/,
      /perceptron/,
      /gradient descent/,
      /backpropagat/,
      /hidden layer/,
      /activation function/,
      /decision boundary/,
    ],
  },
];

function scoreFor(text: string, words: RegExp[]): number {
  let hits = 0;
  for (const word of words) {
    if (word.test(text)) hits += 1;
  }
  return hits;
}

function extractNumber(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  if (!match?.[1]) return undefined;
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

function paramsFor(type: "pendulum" | "flexbox" | "neuralnet", text: string): Partial<RawDetection> {
  if (type === "pendulum") {
    return {
      pendulum: {
        lengthMeters: extractNumber(text, /(\d+(?:\.\d+)?)\s*(?:meter|metre|m\b)/),
        gravity: extractNumber(text, /gravity(?:\s+\w+){0,3}\s+(\d+(?:\.\d+)?)/),
      },
    };
  }
  if (type === "flexbox") {
    const justify = /space-between|space-around|space-evenly|center|flex-start|flex-end/.exec(text);
    return {
      flexbox: {
        justifyContent: justify?.[0] as never,
        flexDirection: /column/.test(text) ? ("column" as const) : undefined,
      },
    };
  }
  return {
    neuralnet: {
      learningRate: extractNumber(text, /learning rate(?:\s+\w+){0,3}\s+(\d+(?:\.\d+)?)/),
      dataset: /xor/.test(text) ? ("xor" as const) : /moons/.test(text) ? ("moons" as const) : undefined,
    },
  };
}

const conceptByType = {
  pendulum: "Pendulum period and simple harmonic motion",
  flexbox: "CSS Flexbox layout",
  neuralnet: "Neural network training",
} as const;

export const mockClassifier: Classifier = {
  name: "mock",
  async classify(input: ClassifierInput): Promise<RawDetection | null> {
    const text = input.windowText.toLowerCase();
    let best: { type: "pendulum" | "flexbox" | "neuralnet"; score: number } | null = null;
    for (const set of keywordSets) {
      const score = scoreFor(text, set.words);
      if (score > 0 && (!best || score > best.score)) {
        best = { type: set.type, score };
      }
    }
    if (!best) {
      return { concept: "unrecognized", confidence: 0.1, widgetType: "none" };
    }
    return {
      concept: conceptByType[best.type],
      confidence: Math.min(0.95, 0.6 + best.score * 0.15),
      widgetType: best.type,
      ...paramsFor(best.type, text),
    };
  },
};
