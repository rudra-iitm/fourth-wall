import {
  ARTIFACT_SPEC_VERSION,
  type Artifact,
  type ArtifactFile,
  type ArtifactPermissions,
  type ArtifactPreview,
  type ParseResult,
} from "./artifact";

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function normalizeFile(input: unknown, errors: string[], path: string): ArtifactFile | null {
  if (typeof input === "string") {
    return { content: input, encoding: "utf-8", complete: true };
  }
  if (!isObject(input) || typeof input.content !== "string") {
    errors.push(`file "${path}" must be a string or { content: string }`);
    return null;
  }
  const encoding = input.encoding === "base64" ? "base64" : "utf-8";
  return {
    content: input.content,
    encoding,
    contentType: typeof input.contentType === "string" ? input.contentType : undefined,
    complete: input.complete !== false,
  };
}

function normalizePermissions(input: unknown): ArtifactPermissions {
  const p = isObject(input) ? input : {};
  const network =
    p.network === "same-origin" || Array.isArray(p.network) ? p.network : "none";
  return {
    network: network as ArtifactPermissions["network"],
    storage: p.storage === true,
    forms: p.forms === true,
    clipboard: p.clipboard === "write" ? "write" : "none",
    fullscreen: p.fullscreen === true,
  };
}

function normalizeViewport(input: unknown): ArtifactPreview["viewport"] {
  if (isObject(input) && typeof input.width === "number" && typeof input.height === "number") {
    return { width: input.width, height: input.height };
  }
  return "responsive";
}

export function parseArtifact(input: unknown): ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isObject(input)) {
    return { ok: false, errors: ["artifact must be an object"] };
  }

  const kind = typeof input.kind === "string" ? input.kind : "";
  if (!kind) errors.push("artifact.kind is required");

  const metaIn = isObject(input.metadata) ? input.metadata : {};
  const title = typeof metaIn.title === "string" && metaIn.title.trim() ? metaIn.title : null;
  if (!title) {
    warnings.push("metadata.title missing — defaulted");
  }

  const files: Record<string, ArtifactFile> = {};
  if (isObject(input.files)) {
    for (const [path, value] of Object.entries(input.files)) {
      const file = normalizeFile(value, errors, path);
      if (file) files[path] = file;
    }
  }

  // `entry` — default per kind if omitted.
  let entry = typeof input.entry === "string" ? input.entry : "";
  if (!entry) {
    if (files["index.html"]) entry = "index.html";
    else if (kind === "html" || kind === "static") entry = "index.html";
    else {
      const first = Object.keys(files)[0];
      if (first) entry = first;
    }
  }

  const needsFiles = kind !== "component-tree";
  if (needsFiles && Object.keys(files).length === 0) {
    errors.push(`artifact.files is empty (required for kind "${kind}")`);
  }
  if (needsFiles && entry && !files[entry]) {
    errors.push(`entry "${entry}" is not present in files`);
  }

  if (errors.length > 0) return { ok: false, errors };

  const artifact: Artifact = {
    specVersion:
      typeof input.specVersion === "string" ? input.specVersion : ARTIFACT_SPEC_VERSION,
    id: typeof input.id === "string" && input.id ? input.id : cryptoId(),
    version: typeof input.version === "number" ? input.version : 1,
    createdAt: typeof input.createdAt === "string" ? input.createdAt : undefined,
    metadata: {
      title: title ?? "Untitled artifact",
      description: typeof metaIn.description === "string" ? metaIn.description : undefined,
      author: typeof metaIn.author === "string" ? metaIn.author : undefined,
      source: typeof metaIn.source === "string" ? metaIn.source : undefined,
      tags: Array.isArray(metaIn.tags) ? metaIn.tags.filter((t) => typeof t === "string") : undefined,
    },
    kind,
    runtime: typeof input.runtime === "string" ? input.runtime : undefined,
    entry,
    files,
    importMap: isObject(input.importMap)
      ? (Object.fromEntries(
          Object.entries(input.importMap).filter(([, v]) => typeof v === "string"),
        ) as Record<string, string>)
      : undefined,
    dependencies: isObject(input.dependencies)
      ? (input.dependencies as Record<string, string>)
      : undefined,
    env: isObject(input.env) ? (input.env as Record<string, string>) : undefined,
    preview: isObject(input.preview)
      ? {
          background: typeof input.preview.background === "string" ? input.preview.background : undefined,
          initialRoute:
            typeof input.preview.initialRoute === "string" ? input.preview.initialRoute : undefined,
          viewport: normalizeViewport(input.preview.viewport),
          autoHeight: input.preview.autoHeight !== false,
        }
      : { viewport: "responsive", autoHeight: true },
    permissions: normalizePermissions(input.permissions),
    capabilities: Array.isArray(input.capabilities)
      ? input.capabilities.filter((c) => typeof c === "string")
      : undefined,
    x: isObject(input.x) ? (input.x as Record<string, unknown>) : undefined,
  };

  return { ok: true, artifact, warnings };
}

function cryptoId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `art_${Math.abs(hashString(String(Date.now())))}`;
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h << 5) - h + s.charCodeAt(i);
  return h;
}
