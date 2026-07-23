import type { RawDetection } from "./schemas.js";

export interface ClassifierInput {
  windowText: string;
  title?: string;
}

export interface Classifier {
  name: string;
  classify(input: ClassifierInput): Promise<RawDetection | null>;
}
