import {
  isHostToExecutor,
  type ExecutorInstanceEvent,
  type ExecutorMount,
  type ExecutorReady,
} from "../runtime/executorProtocol";
import type { ArtifactFile, ArtifactPatch } from "../shared/artifact";
import type { Theme } from "../shared/protocol";

interface Instance {
  id: string;
  frame: HTMLIFrameElement;
  files: Record<string, ArtifactFile>;
  entry: string;
  importMap?: Record<string, string>;
  theme: Theme;
  blobUrls: string[];
}

const instances = new Map<string, Instance>();
const frameToInstance = new WeakMap<Window, string>();
let hostOrigin: string | null = null;

window.addEventListener("message", (event) => {
  if (event.source && frameToInstance.has(event.source as Window)) {
    relayFrameMessage(frameToInstance.get(event.source as Window)!, event.data);
    return;
  }

  if (event.source !== window.parent) return;
  if (!isHostToExecutor(event.data)) return;
  if (hostOrigin === null) hostOrigin = event.origin;
  else if (event.origin !== hostOrigin) return;

  const msg = event.data;
  switch (msg.type) {
    case "exec/mount":
      mount(msg);
      break;
    case "exec/patch":
      applyPatch(msg.instanceId, msg.patch);
      break;
    case "exec/theme":
      setTheme(msg.instanceId, msg.theme);
      break;
    case "exec/dispose":
      dispose(msg.instanceId);
      break;
  }
});

function toHost(message: ExecutorInstanceEvent | ExecutorReady): void {
  window.parent.postMessage(message, hostOrigin ?? "*");
}

function mount(msg: ExecutorMount): void {
  dispose(msg.instanceId);

  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts allow-forms");
  frame.title = "Generated app";
  frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0;";
  document.body.appendChild(frame);

  const instance: Instance = {
    id: msg.instanceId,
    frame,
    files: msg.files,
    entry: msg.entry,
    importMap: msg.importMap,
    theme: msg.theme,
    blobUrls: [],
  };
  instances.set(msg.instanceId, instance);
  if (frame.contentWindow) frameToInstance.set(frame.contentWindow, msg.instanceId);

  render(instance);
}

function render(instance: Instance): void {
  const entryFile = instance.files[instance.entry];
  if (!entryFile || entryFile.complete === false) return;

  revokeBlobs(instance);
  const html = assembleHtml(instance);
  instance.frame.srcdoc = html;
  instance.frame.addEventListener(
    "load",
    () => {
      if (instance.frame.contentWindow) {
        frameToInstance.set(instance.frame.contentWindow, instance.id);
      }
    },
    { once: true },
  );
}

function decode(file: ArtifactFile): string {
  return file.encoding === "base64" ? atob(file.content) : file.content;
}

function mimeFor(path: string): string {
  if (path.endsWith(".css")) return "text/css";
  if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
  if (path.endsWith(".json")) return "application/json";
  if (path.endsWith(".svg")) return "image/svg+xml";
  return "text/plain";
}

function assembleHtml(instance: Instance): string {
  let html = decode(instance.files[instance.entry]!);

  for (const [path, file] of Object.entries(instance.files)) {
    if (path === instance.entry) continue;
    const blob = new Blob([decode(file)], { type: file.contentType ?? mimeFor(path) });
    const url = URL.createObjectURL(blob);
    instance.blobUrls.push(url);
    for (const ref of [path, `./${path}`, `/${path}`]) {
      html = html.split(`"${ref}"`).join(`"${url}"`).split(`'${ref}'`).join(`'${url}'`);
    }
  }

  const importMapTag = instance.importMap
    ? `<script type="importmap">${JSON.stringify({ imports: instance.importMap })}</script>`
    : "";
  const themeAttr = `<script>document.documentElement.dataset.theme=${JSON.stringify(instance.theme)};</script>`;
  const bootstrap = `<script>${FRAME_BOOTSTRAP}</script>`;

  const inject = `${importMapTag}${themeAttr}${bootstrap}`;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}${inject}`);
  }
  return `${inject}${html}`;
}

function applyPatch(id: string, patch: ArtifactPatch): void {
  const instance = instances.get(id);
  if (!instance) return;
  switch (patch.op) {
    case "put-file":
      instance.files[patch.path] = patch.file;
      break;
    case "append-file": {
      const existing = instance.files[patch.path];
      const base = existing ? decode(existing) : "";
      instance.files[patch.path] = {
        content: base + patch.chunk,
        encoding: "utf-8",
        complete: patch.complete ?? false,
      };
      break;
    }
    case "delete-file":
      delete instance.files[patch.path];
      break;
    case "set-entry":
      instance.entry = patch.entry;
      break;
    case "patch-import-map":
      instance.importMap = { ...instance.importMap, ...patch.importMap };
      break;
    case "commit":
      if (instance.files[instance.entry]) {
        instance.files[instance.entry]!.complete = true;
      }
      break;
    default:
      break;
  }
  render(instance);
}

function setTheme(id: string, theme: Theme): void {
  const instance = instances.get(id);
  if (!instance) return;
  instance.theme = theme;
  instance.frame.contentWindow?.postMessage({ __fwFrame: "theme", theme }, "*");
}

function dispose(id: string): void {
  const instance = instances.get(id);
  if (!instance) return;
  revokeBlobs(instance);
  instance.frame.remove();
  instances.delete(id);
}

function revokeBlobs(instance: Instance): void {
  for (const url of instance.blobUrls) URL.revokeObjectURL(url);
  instance.blobUrls = [];
}

function relayFrameMessage(instanceId: string, data: unknown): void {
  if (typeof data !== "object" || data === null) return;
  const d = data as { __fwFrame?: string; height?: number; message?: string; url?: string };
  if (d.__fwFrame === "height" && typeof d.height === "number") {
    emit(instanceId, { type: "height", px: d.height });
  } else if (d.__fwFrame === "ready") {
    emit(instanceId, { type: "ready" });
  } else if (d.__fwFrame === "error" && typeof d.message === "string") {
    emit(instanceId, { type: "error", message: d.message });
  } else if (d.__fwFrame === "open-url" && typeof d.url === "string") {
    emit(instanceId, { type: "open-url", url: d.url });
  }
}

function emit(instanceId: string, event: ExecutorInstanceEvent["event"]): void {
  toHost({ type: "exec/event", instanceId, event });
}

const FRAME_BOOTSTRAP = `
(function(){
  var P = window.parent;
  function send(m){ try { P.postMessage(m, '*'); } catch(e){} }
  var raf = 0, last = -1;
  function report(){
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function(){
      var h = Math.max(
        document.documentElement.scrollHeight,
        document.body ? document.body.scrollHeight : 0
      );
      if (h !== last && h > 0){ last = h; send({ __fwFrame:'height', height:h }); }
    });
  }
  window.addEventListener('error', function(e){ send({ __fwFrame:'error', message: (e && e.message) || 'Script error' }); });
  window.addEventListener('unhandledrejection', function(e){ send({ __fwFrame:'error', message: 'Unhandled rejection: ' + ((e && e.reason && e.reason.message) || e.reason) }); });
  window.addEventListener('message', function(e){
    var d = e.data;
    if (d && d.__fwFrame === 'theme'){ document.documentElement.dataset.theme = d.theme; }
  });
  // Relay http(s) link clicks to the host (sandboxed frames can't navigate top).
  document.addEventListener('click', function(e){
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (a && /^https?:/i.test(a.href)){ e.preventDefault(); send({ __fwFrame:'open-url', url: a.href }); }
  }, true);
  function boot(){
    send({ __fwFrame:'ready' });
    report();
    if (window.ResizeObserver){ new ResizeObserver(report).observe(document.documentElement); }
  }
  if (document.readyState === 'loading'){ document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
`;

const ready: ExecutorReady = { type: "exec/ready" };
window.parent.postMessage(ready, "*");
