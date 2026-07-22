import { createRoot, type Root } from "react-dom/client";
import { Fragment, type ReactNode } from "react";
import type { Artifact, ArtifactPatch, ComponentNode } from "../../shared/artifact";
import type { Theme } from "../../shared/protocol";
import type { Runtime, RuntimeContext, RuntimeHandle } from "../types";

export const componentTreeRuntime: Runtime = {
  id: "component-tree",
  label: "Component Tree (no-code, sandbox-free)",
  kinds: ["component-tree"],
  isAvailable: () => true,
  canRender: (a) => getTree(a) !== null,
  async mount(artifact, ctx) {
    return new ComponentTreeHandle(artifact, ctx);
  },
};

function getTree(artifact: Artifact): ComponentNode | null {
  const tree = artifact.x?.tree;
  if (tree && typeof tree === "object" && typeof (tree as ComponentNode).type === "string") {
    return tree as ComponentNode;
  }
  return null;
}

class ComponentTreeHandle implements RuntimeHandle {
  readonly runtimeId = "component-tree";
  private root: Root;
  private tree: ComponentNode | null;
  private readonly ro: ResizeObserver;

  constructor(
    artifact: Artifact,
    private readonly ctx: RuntimeContext,
  ) {
    this.tree = getTree(artifact);
    ctx.container.dataset.theme = ctx.theme;
    this.root = createRoot(ctx.container);
    this.render();

    let raf = 0;
    let last = -1;
    this.ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = ctx.container.scrollHeight;
        if (h !== last && h > 0) {
          last = h;
          ctx.emit({ type: "height", px: h });
        }
      });
    });
    this.ro.observe(ctx.container);
    queueMicrotask(() => ctx.emit({ type: "ready" }));
  }

  private render(): void {
    this.root.render(
      <Renderer node={this.tree} emit={(e) => this.ctx.emit(e)} />,
    );
  }

  async update(artifact: Artifact): Promise<void> {
    this.tree = getTree(artifact);
    this.render();
  }

  async applyPatch(patch: ArtifactPatch): Promise<void> {
    if (patch.op === "tree") {
      this.tree = patch.tree;
      this.render();
    }
  }

  setTheme(theme: Theme): void {
    this.ctx.container.dataset.theme = theme;
  }

  dispose(): void {
    this.ro.disconnect();
    const root = this.root;
    queueMicrotask(() => root.unmount());
  }
}

type Emit = RuntimeContext["emit"];

function Renderer({ node, emit }: { node: ComponentNode | null; emit: Emit }) {
  if (!node) return null;
  return <div className="ct-root">{renderNode(node, emit)}</div>;
}

function renderChildren(node: ComponentNode, emit: Emit): ReactNode {
  return (node.children ?? []).map((child, i) => (
    <Fragment key={i}>
      {typeof child === "string" ? child : renderNode(child, emit)}
    </Fragment>
  ));
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" ? v : fallback;
}
function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function renderNode(node: ComponentNode, emit: Emit): ReactNode {
  const p = node.props ?? {};
  switch (node.type) {
    case "stack":
      return (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: `${num(p.gap, 12)}px`,
            padding: `${num(p.padding, 0)}px`,
            alignItems: str(p.align, "stretch") as "stretch",
          }}
        >
          {renderChildren(node, emit)}
        </div>
      );
    case "row":
      return (
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            gap: `${num(p.gap, 12)}px`,
            flexWrap: "wrap",
            alignItems: str(p.align, "center") as "center",
          }}
        >
          {renderChildren(node, emit)}
        </div>
      );
    case "card":
      return (
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: `${num(p.radius, 14)}px`,
            padding: `${num(p.padding, 16)}px`,
          }}
        >
          {renderChildren(node, emit)}
        </div>
      );
    case "heading":
      return (
        <div style={{ fontSize: `${num(p.size, 18)}px`, fontWeight: 700, color: "var(--text)", letterSpacing: "-0.01em" }}>
          {renderChildren(node, emit)}
        </div>
      );
    case "text":
      return (
        <div style={{ fontSize: `${num(p.size, 13)}px`, lineHeight: 1.5, color: p.dim ? "var(--dim)" : "var(--text)" }}>
          {renderChildren(node, emit)}
        </div>
      );
    case "badge":
      return (
        <span
          style={{
            display: "inline-block",
            fontSize: "10px",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            padding: "3px 8px",
            borderRadius: "999px",
            color: "#fff",
            background: "var(--accent)",
          }}
        >
          {renderChildren(node, emit)}
        </span>
      );
    case "button":
      return (
        <button
          type="button"
          className="ct-button"
          onClick={() => {
            const href = str(p.href);
            if (href) emit({ type: "open-url", url: href });
          }}
        >
          {renderChildren(node, emit)}
        </button>
      );
    case "divider":
      return <div style={{ height: 1, background: "var(--border)", margin: "4px 0" }} />;
    case "spacer":
      return <div style={{ height: `${num(p.size, 8)}px` }} />;
    default:
      // Unknown/untrusted type → render nothing. Fail-safe by construction.
      return null;
  }
}
