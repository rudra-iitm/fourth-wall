import { LRUCache } from "lru-cache";
import type { Classifier } from "./classifier.js";
import { buildSpec, type DetectRequest, type DetectResponse } from "./schemas.js";

export interface DetectionServiceOptions {
  classifier: Classifier;
  segmentSeconds: number;
  cacheMaxEntries: number;
  cacheTtlSeconds: number;
}

interface CacheValue {
  spec: DetectResponse["spec"];
}

export class DetectionService {
  private readonly cache: LRUCache<string, CacheValue>;
  private readonly inflight = new Map<string, Promise<CacheValue>>();

  constructor(private readonly options: DetectionServiceOptions) {
    this.cache = new LRUCache({
      max: options.cacheMaxEntries,
      ttl: options.cacheTtlSeconds * 1000,
    });
  }

  get cacheTtlSeconds(): number {
    return this.options.cacheTtlSeconds;
  }

  async detect(request: DetectRequest): Promise<DetectResponse> {
    const key = `${request.videoId}:${request.segmentIndex}`;
    const hit = this.cache.get(key);
    if (hit) return { spec: hit.spec, cached: true };

    const pending = this.inflight.get(key);
    if (pending) {
      const value = await pending;
      return { spec: value.spec, cached: true };
    }

    const work = this.run(request, key);
    this.inflight.set(key, work);
    try {
      const value = await work;
      return { spec: value.spec, cached: false };
    } finally {
      this.inflight.delete(key);
    }
  }

  private async run(request: DetectRequest, key: string): Promise<CacheValue> {
    const raw = await this.options.classifier
      .classify({ windowText: request.windowText, title: request.title })
      .catch(() => null);
    let spec: DetectResponse["spec"] = null;
    if (raw) {
      try {
        spec = buildSpec(raw, request.segmentIndex, this.options.segmentSeconds);
      } catch {
        spec = null;
      }
    }
    const value: CacheValue = { spec };
    this.cache.set(key, value);
    return value;
  }
}
