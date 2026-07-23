import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.string().default("127.0.0.1"),
  GEMINI_API_KEY: z.string().min(10).optional(),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_MOCK: z.coerce.boolean().default(false),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(8000),
  MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.7),
  DWELL_SECONDS: z.coerce.number().int().min(0).max(300).default(20),
  SEGMENT_SECONDS: z.coerce.number().int().min(5).max(120).default(15),
  CONSISTENCY_WINDOWS: z.coerce.number().int().min(1).max(10).default(2),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(60),
  CACHE_MAX_ENTRIES: z.coerce.number().int().min(1).default(500),
  CACHE_TTL_SECONDS: z.coerce.number().int().min(1).default(21600),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(overrides: Partial<Record<string, string>> = {}): Env {
  return envSchema.parse({ ...process.env, ...overrides });
}
