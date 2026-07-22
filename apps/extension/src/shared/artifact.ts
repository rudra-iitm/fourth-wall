export const ARTIFACT_SPEC_VERSION = "1.0" as const;


export type ArtifactKind =
  | "html"
  | "static"
  | "esm"
  | "component-tree"
  | "sandpack"
  | "webcontainer"
  | (string & {});

export type FileEncoding = "utf-8" | "base64";

export interface ArtifactFile {
  content: string;
  encoding?: FileEncoding;
  contentType?: string;
  complete?: boolean;
}

export interface ArtifactAsset {
  url?: string;
  content?: string;
  encoding?: FileEncoding;
  contentType?: string;
}

export interface ArtifactPermissions {
  network?: "none" | "same-origin" | string[];
  storage?: boolean;
  forms?: boolean;
  clipboard?: "none" | "write";
  fullscreen?: boolean;
}

export interface ArtifactMetadata {
  title: string;
  description?: string;
  author?: string;
  source?: string;
  tags?: string[];
}

export interface ArtifactPreview {
  background?: string;
  initialRoute?: string;
  viewport?: "responsive" | { width: number; height: number };
  autoHeight?: boolean;
}

export interface Artifact {
  specVersion: typeof ARTIFACT_SPEC_VERSION | string;
  id: string;
  version: number;
  createdAt?: string;

  metadata: ArtifactMetadata;

  kind: ArtifactKind;
  runtime?: string;
  runtimeRequirements?: {
    minSpecVersion?: string;
    features?: string[];
  };

  entry: string;
  files: Record<string, ArtifactFile>;
  importMap?: Record<string, string>;
  dependencies?: Record<string, string>;

  assets?: Record<string, ArtifactAsset>;

  env?: Record<string, string>;
  preview?: ArtifactPreview;
  permissions?: ArtifactPermissions;

  capabilities?: string[];
  x?: Record<string, unknown>;
}

export type ArtifactPatch =
  | { op: "put-file"; path: string; file: ArtifactFile }
  | { op: "append-file"; path: string; chunk: string; complete?: boolean }
  | { op: "delete-file"; path: string }
  | { op: "set-entry"; entry: string }
  | { op: "merge-metadata"; metadata: Partial<ArtifactMetadata> }
  | { op: "patch-import-map"; importMap: Record<string, string> }
  | { op: "tree"; tree: ComponentNode }
  | { op: "commit" };

export interface ComponentNode {
  type: string;
  props?: Record<string, unknown>;
  children?: Array<ComponentNode | string>;
  key?: string;
}

export interface ParseOk {
  ok: true;
  artifact: Artifact;
  warnings: string[];
}
export interface ParseErr {
  ok: false;
  errors: string[];
}
export type ParseResult = ParseOk | ParseErr;
