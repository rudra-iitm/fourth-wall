import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";
import type { Classifier } from "../src/classifier.js";

const apps: FastifyInstance[] = [];

async function makeApp(
  env: Partial<Record<string, string>> = {},
  classifier?: Classifier,
): Promise<FastifyInstance> {
  const app = await buildServer({ env: { GEMINI_MOCK: "1", ...env }, classifier });
  apps.push(app);
  return app;
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

function detectBody(windowText: string, segmentIndex = 0, videoId = "abc123def45"): object {
  return { videoId, segmentIndex, windowText };
}

describe("healthz", () => {
  it("reports ok and the active classifier mode", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "GET", url: "/healthz" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, mode: "mock" });
  });
});

describe("config", () => {
  it("serves tunables", async () => {
    const app = await makeApp({ MIN_CONFIDENCE: "0.8" });
    const res = await app.inject({ method: "GET", url: "/v1/config" });
    expect(res.json()).toMatchObject({
      minConfidence: 0.8,
      dwellSeconds: 12,
      segmentSeconds: 15,
      consistencyWindows: 2,
    });
  });
});

describe("concepts:detect validation", () => {
  it("rejects a missing body", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: {},
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("invalid_request");
  });

  it("rejects an over-long window", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody("x".repeat(9000)),
    });
    expect(res.statusCode).toBe(400);
  });
});

describe("concepts:detect classification", () => {
  it("detects a pendulum concept with extracted length", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody(
        "as we increase the length of the pendulum to 2 meters the time period of oscillation grows",
        3,
      ),
    });
    expect(res.statusCode).toBe(200);
    const { spec, cached } = res.json();
    expect(cached).toBe(false);
    expect(spec.widgetType).toBe("pendulum");
    expect(spec.confidence).toBeGreaterThan(0.7);
    expect(spec.params.lengthMeters).toBe(2);
    expect(spec.segmentStart).toBe(45);
    expect(spec.segmentEnd).toBe(60);
  });

  it("detects flexbox with the mentioned justify-content", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody("set justify-content to space-between in your flexbox container"),
    });
    const { spec } = res.json();
    expect(spec.widgetType).toBe("flexbox");
    expect(spec.params.justifyContent).toBe("space-between");
  });

  it("detects a neural network concept", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody(
        "the neural network adjusts its weights through gradient descent to move the decision boundary",
      ),
    });
    const { spec } = res.json();
    expect(spec.widgetType).toBe("neuralnet");
    expect(spec.params.hiddenNeurons).toBe(6);
  });

  it("detects an atwood machine with both masses", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody(
        "consider a pulley with a 2 kg mass on one side and a 4 kg mass on the other, the tension in the rope",
      ),
    });
    const { spec } = res.json();
    expect(spec.widgetType).toBe("pulley");
    expect(spec.params.massLeftKg).toBe(2);
    expect(spec.params.massRightKg).toBe(4);
  });

  it("detects projectile motion with the stated angle", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody(
        "we launch the projectile at 30 degrees and trace its trajectory to find the range",
      ),
    });
    const { spec } = res.json();
    expect(spec.widgetType).toBe("projectile");
    expect(spec.params.angleDeg).toBe(30);
  });

  it("detects standing waves", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody(
        "when the reflected wave meets the incoming wave you get a standing wave with fixed nodes and a set wavelength",
      ),
    });
    const { spec } = res.json();
    expect(spec.widgetType).toBe("waves");
    expect(spec.params.mode).toBe("standing");
  });

  it("detects hooke's law with a spring", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody(
        "hooke's law says the restoring force of the spring is proportional to displacement, with spring constant k of 20",
      ),
    });
    const { spec } = res.json();
    expect(spec.widgetType).toBe("spring");
    expect(spec.params.springConstant).toBe(20);
  });

  it("detects a sorting algorithm lesson", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody(
        "bubble sort compares adjacent elements and swaps them until the array is sorted",
      ),
    });
    const { spec } = res.json();
    expect(spec.widgetType).toBe("sorting");
    expect(spec.params.algorithm).toBe("bubble");
  });

  it("detects derivatives with the tangent explorer", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody(
        "the derivative is the slope of the tangent line as the secant width shrinks to zero",
      ),
    });
    const { spec } = res.json();
    expect(spec.widgetType).toBe("derivative");
  });

  it("returns a null spec for off-topic content", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody("today we are going to review the history of the roman empire"),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().spec).toBeNull();
  });
});

describe("caching", () => {
  it("serves the second identical request from cache", async () => {
    const app = await makeApp();
    const payload = detectBody("the pendulum time period depends on length", 7);
    const first = await app.inject({ method: "POST", url: "/v1/concepts:detect", payload });
    const second = await app.inject({ method: "POST", url: "/v1/concepts:detect", payload });
    expect(first.json().cached).toBe(false);
    expect(second.json().cached).toBe(true);
    expect(second.json().spec).toEqual(first.json().spec);
    expect(second.headers["cache-control"]).toContain("max-age=");
  });

  it("caches per segment", async () => {
    const app = await makeApp();
    const first = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody("pendulum oscillation basics", 1),
    });
    const other = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody("pendulum oscillation basics", 2),
    });
    expect(first.json().cached).toBe(false);
    expect(other.json().cached).toBe(false);
  });
});

describe("model response validation", () => {
  it("degrades to a null spec when the classifier yields garbage", async () => {
    const garbage: Classifier = {
      name: "garbage",
      classify: async () => ({ nonsense: true }) as never,
    };
    const app = await makeApp({}, garbage);
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody("pendulum length and period", 9),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().spec).toBeNull();
  });

  it("degrades to a null spec when the classifier throws", async () => {
    const failing: Classifier = {
      name: "failing",
      classify: async () => {
        throw new Error("model unavailable");
      },
    };
    const app = await makeApp({}, failing);
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody("pendulum length and period", 9),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().spec).toBeNull();
  });

  it("does not cache classifier failures, so recovery is immediate", async () => {
    let calls = 0;
    const flaky: Classifier = {
      name: "flaky",
      classify: async () => {
        calls += 1;
        if (calls === 1) throw new Error("quota exceeded");
        return {
          concept: "pendulum period",
          confidence: 0.9,
          widgetType: "pendulum" as const,
        };
      },
    };
    const app = await makeApp({}, flaky);
    const payload = detectBody("the pendulum period grows with length", 3);
    const first = await app.inject({ method: "POST", url: "/v1/concepts:detect", payload });
    expect(first.statusCode).toBe(200);
    expect(first.json().spec).toBeNull();
    expect(first.headers["cache-control"]).toBe("no-store");
    const second = await app.inject({ method: "POST", url: "/v1/concepts:detect", payload });
    expect(second.json().spec?.widgetType).toBe("pendulum");
    expect(second.json().cached).toBe(false);
  });

  it("clamps out-of-range model params to safe values", async () => {
    const wild: Classifier = {
      name: "wild",
      classify: async () => ({
        concept: "pendulum",
        confidence: 0.9,
        widgetType: "pendulum" as const,
        pendulum: { lengthMeters: 5000, gravity: -3 },
      }),
    };
    const app = await makeApp({}, wild);
    const res = await app.inject({
      method: "POST",
      url: "/v1/concepts:detect",
      payload: detectBody("pendulum stuff", 0),
    });
    const { spec } = res.json();
    expect(spec.params.lengthMeters).toBe(1);
    expect(spec.params.gravity).toBe(9.8);
  });
});

describe("rate limiting", () => {
  it("returns 429 beyond the per-minute budget", async () => {
    const app = await makeApp({ RATE_LIMIT_MAX: "3" });
    const payload = detectBody("pendulum period", 0);
    for (let i = 0; i < 3; i += 1) {
      const ok = await app.inject({ method: "POST", url: "/v1/concepts:detect", payload });
      expect(ok.statusCode).toBe(200);
    }
    const blocked = await app.inject({ method: "POST", url: "/v1/concepts:detect", payload });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error).toBe("rate_limited");
  });

  it("never rate limits health checks", async () => {
    const app = await makeApp({ RATE_LIMIT_MAX: "1" });
    for (let i = 0; i < 5; i += 1) {
      const res = await app.inject({ method: "GET", url: "/healthz" });
      expect(res.statusCode).toBe(200);
    }
  });
});

describe("telemetry", () => {
  it("accepts a counter event", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/telemetry",
      payload: { event: "materialize", widgetType: "pendulum" },
    });
    expect(res.statusCode).toBe(204);
  });

  it("rejects unknown events", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/telemetry",
      payload: { event: "steal-data" },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe("cors", () => {
  it("allows extension origins", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "GET",
      url: "/healthz",
      headers: { origin: "chrome-extension://abcdefghijklmnop" },
    });
    expect(res.headers["access-control-allow-origin"]).toBe("chrome-extension://abcdefghijklmnop");
  });

  it("does not allow arbitrary web origins", async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: "GET",
      url: "/healthz",
      headers: { origin: "https://evil.example" },
    });
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
