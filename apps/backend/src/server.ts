import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import type { Classifier } from "./classifier.js";
import { DetectionService } from "./detectionService.js";
import { loadEnv, type Env } from "./env.js";
import { createGeminiClassifier } from "./geminiClassifier.js";
import { mockClassifier } from "./mockClassifier.js";
import { detectRequestSchema, telemetryRequestSchema } from "./schemas.js";

export interface BuildServerOptions {
  env?: Partial<Record<string, string>>;
  classifier?: Classifier;
}

function pickClassifier(env: Env, override?: Classifier): Classifier {
  if (override) return override;
  if (env.GEMINI_MOCK || !env.GEMINI_API_KEY) return mockClassifier;
  return createGeminiClassifier(env.GEMINI_API_KEY, env.GEMINI_MODEL, env.GEMINI_TIMEOUT_MS);
}

export async function buildServer(options: BuildServerOptions = {}): Promise<FastifyInstance> {
  const env = loadEnv(options.env);
  const classifier = pickClassifier(env, options.classifier);
  const detection = new DetectionService({
    classifier,
    segmentSeconds: env.SEGMENT_SECONDS,
    cacheMaxEntries: env.CACHE_MAX_ENTRIES,
    cacheTtlSeconds: env.CACHE_TTL_SECONDS,
  });
  const telemetryCounts = new Map<string, number>();
  const startedAt = Date.now();

  const app = Fastify({ logger: false });

  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin || origin.startsWith("chrome-extension://")) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  });

  await app.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: "1 minute",
    allowList: (request) => request.url === "/healthz",
  });

  app.get("/healthz", async () => ({
    ok: true,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    mode: classifier.name,
  }));

  app.get("/v1/config", async () => ({
    minConfidence: env.MIN_CONFIDENCE,
    dwellSeconds: env.DWELL_SECONDS,
    segmentSeconds: env.SEGMENT_SECONDS,
    consistencyWindows: env.CONSISTENCY_WINDOWS,
  }));

  app.post("/v1/concepts::detect", async (request, reply) => {
    const parsed = detectRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: "invalid_request", issues: parsed.error.issues.slice(0, 5) };
    }
    const result = await detection.detect(parsed.data);
    if (result.transient) {
      reply.header("cache-control", "no-store");
      return { spec: null, cached: false };
    }
    reply.header("cache-control", `max-age=${detection.cacheTtlSeconds}`);
    return { spec: result.spec, cached: result.cached };
  });

  app.post("/v1/telemetry", async (request, reply) => {
    const parsed = telemetryRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: "invalid_request" };
    }
    const key = `${parsed.data.event}:${parsed.data.widgetType ?? "all"}`;
    telemetryCounts.set(key, (telemetryCounts.get(key) ?? 0) + 1);
    reply.code(204);
    return null;
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.statusCode === 429) {
      reply.code(429).send({ error: "rate_limited" });
      return;
    }
    if (request.url.includes("concepts:detect")) {
      reply.code(200).send({ spec: null, cached: false });
      return;
    }
    reply.code(500).send({ error: "internal" });
  });

  return app;
}
