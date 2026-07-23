import type { Classifier, ClassifierInput } from "./classifier.js";
import type { RawDetection } from "./schemas.js";

type MockType = Exclude<RawDetection["widgetType"], "none">;

const keywordSets: Array<{ type: MockType; words: RegExp[] }> = [
  {
    type: "pendulum",
    words: [/pendulum/, /time period/, /\bbob\b/, /period of a pendulum/],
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
  {
    type: "pulley",
    words: [/pulley/, /atwood/, /tension/, /connected masses/, /rope over/],
  },
  {
    type: "projectile",
    words: [/projectile/, /trajectory/, /launch angle/, /\brange\b/, /thrown/, /cannon/],
  },
  {
    type: "waves",
    words: [/wavelength/, /interference/, /superposition/, /standing wave/, /\bwaves?\b/, /crest/],
  },
  {
    type: "spring",
    words: [/hooke/, /spring constant/, /mass[- ]spring/, /\bspring\b/, /restoring force/],
  },
  {
    type: "sorting",
    words: [
      /bubble sort/,
      /insertion sort/,
      /selection sort/,
      /quick ?sort/,
      /merge sort/,
      /sorting algorithm/,
      /\bsorted\b/,
    ],
  },
  {
    type: "derivative",
    words: [/derivative/, /tangent line/, /slope of/, /differentiation/, /d\/dx/, /\btangent\b/],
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

function paramsFor(type: MockType, text: string): Partial<RawDetection> {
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
  if (type === "neuralnet") {
    return {
      neuralnet: {
        learningRate: extractNumber(text, /learning rate(?:\s+\w+){0,3}\s+(\d+(?:\.\d+)?)/),
        dataset: /xor/.test(text) ? ("xor" as const) : /moons/.test(text) ? ("moons" as const) : undefined,
      },
    };
  }
  if (type === "pulley") {
    const masses = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:kg|kilogram)/g)].map((m) =>
      Number.parseFloat(m[1] ?? ""),
    );
    return {
      pulley: {
        massLeftKg: Number.isFinite(masses[0]) ? masses[0] : undefined,
        massRightKg: Number.isFinite(masses[1]) ? masses[1] : undefined,
      },
    };
  }
  if (type === "projectile") {
    return {
      projectile: {
        angleDeg: extractNumber(text, /(\d+(?:\.\d+)?)\s*degree/),
        speed: extractNumber(text, /(\d+(?:\.\d+)?)\s*(?:m\/s|meters? per second)/),
      },
    };
  }
  if (type === "waves") {
    return {
      waves: {
        mode: /standing wave/.test(text)
          ? ("standing" as const)
          : /interference|superposition/.test(text)
            ? ("interference" as const)
            : undefined,
      },
    };
  }
  if (type === "spring") {
    return {
      spring: {
        springConstant: extractNumber(text, /spring constant(?:\s+\w+){0,3}\s+(\d+(?:\.\d+)?)/),
      },
    };
  }
  if (type === "sorting") {
    const algorithm = /quick ?sort/.test(text)
      ? ("quick" as const)
      : /insertion sort/.test(text)
        ? ("insertion" as const)
        : /selection sort/.test(text)
          ? ("selection" as const)
          : /bubble sort/.test(text)
            ? ("bubble" as const)
            : undefined;
    return { sorting: { algorithm } };
  }
  return {
    derivative: {
      functionType: /sine|sin\(/.test(text)
        ? ("sine" as const)
        : /cubic|x cubed|x\^3/.test(text)
          ? ("cubic" as const)
          : /exponential|e\^x/.test(text)
            ? ("exponential" as const)
            : undefined,
    },
  };
}

const conceptByType: Record<MockType, string> = {
  pendulum: "Pendulum period and simple harmonic motion",
  flexbox: "CSS Flexbox layout",
  neuralnet: "Neural network training",
  pulley: "Atwood machine and rope tension",
  projectile: "Projectile motion",
  waves: "Wave behavior and superposition",
  spring: "Hooke's law and mass-spring oscillation",
  sorting: "Sorting algorithms",
  derivative: "Derivatives and tangent slopes",
};

export const mockClassifier: Classifier = {
  name: "mock",
  async classify(input: ClassifierInput): Promise<RawDetection | null> {
    const text = input.windowText.toLowerCase();
    let best: { type: MockType; score: number } | null = null;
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
