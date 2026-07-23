import type { FlexboxParams, WidgetParams } from "../shared/spec.js";
import { actionButton, controlsRow } from "./controls.js";
import {
  parameterCard,
  parameterGrid,
  segmentedControl,
  selectCard,
  type ParameterCard,
  type SegmentedControl,
  type SelectCard,
} from "./lab/components.js";
import type { WidgetModule } from "./types.js";

const DIRECTIONS = ["row", "row-reverse", "column", "column-reverse"] as const;
const JUSTIFY = [
  "flex-start",
  "flex-end",
  "center",
  "space-between",
  "space-around",
  "space-evenly",
] as const;
const ALIGN = ["stretch", "flex-start", "flex-end", "center", "baseline"] as const;
const WRAP = ["nowrap", "wrap", "wrap-reverse"] as const;

const ITEM_COLORS = [
  "#3ea6ff",
  "#ff6d3f",
  "#2ba640",
  "#b56cf0",
  "#f0b400",
  "#48c2c5",
  "#e5619b",
  "#8ab4f8",
];

const ITEM_BASE_STYLE = [
  "font: 500 1.2rem 'Roboto', sans-serif",
  "border: none",
  "border-radius: 8px",
  "color: #0f0f0f",
  "padding: 14px 12px",
  "min-width: 52px",
  "min-height: 40px",
  "cursor: pointer",
  "transition: flex-grow 380ms cubic-bezier(0.22,1,0.36,1), transform 160ms cubic-bezier(0.34,1.56,0.64,1), box-shadow 180ms ease",
].join(";");

function defaultParams(): FlexboxParams {
  return {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "stretch",
    flexWrap: "nowrap",
    gap: 8,
    itemCount: 4,
  };
}

function asFlexboxParams(params: WidgetParams): FlexboxParams {
  const merged = { ...defaultParams(), ...(params as Partial<FlexboxParams>) };
  return {
    ...merged,
    gap: Math.min(48, Math.max(0, merged.gap)),
    itemCount: Math.round(Math.min(8, Math.max(2, merged.itemCount))),
  };
}

export function createFlexboxWidget(): WidgetModule {
  let params = defaultParams();
  let grows: number[] = [];

  let preview: HTMLElement;
  let codeEl: HTMLElement;
  let copyButton: HTMLButtonElement;
  let directionSelect: SelectCard;
  let justifySelect: SelectCard;
  let alignSelect: SelectCard;
  let wrapSegment: SegmentedControl;
  let gapCard: ParameterCard;
  let countCard: ParameterCard;
  let copyResetTimer = 0;

  function ensureGrows(): void {
    while (grows.length < params.itemCount) grows.push(0);
    grows = grows.slice(0, params.itemCount);
  }

  function cssText(): string {
    const lines = [
      ".container {",
      "  display: flex;",
      `  flex-direction: ${params.flexDirection};`,
      `  justify-content: ${params.justifyContent};`,
      `  align-items: ${params.alignItems};`,
      `  flex-wrap: ${params.flexWrap};`,
      `  gap: ${params.gap}px;`,
      "}",
    ];
    grows.forEach((grow, index) => {
      if (grow > 0) {
        lines.push(`.item-${index + 1} { flex-grow: ${grow}; }`);
      }
    });
    return lines.join("\n");
  }

  function renderCode(): void {
    codeEl.replaceChildren();
    for (const line of cssText().split("\n")) {
      const propertyMatch = /^(\s*)([a-z-]+)(: )(.*)(;)$/.exec(line);
      if (propertyMatch) {
        const key = document.createElement("span");
        key.className = "k";
        key.textContent = propertyMatch[2] ?? "";
        const value = document.createElement("span");
        value.className = "v";
        value.textContent = propertyMatch[4] ?? "";
        codeEl.append(propertyMatch[1] ?? "", key, propertyMatch[3] ?? "", value, propertyMatch[5] ?? "", "\n");
      } else {
        codeEl.append(line, "\n");
      }
    }
  }

  function itemLabel(index: number): string {
    const grow = grows[index] ?? 0;
    return grow > 0 ? `${index + 1} · grow ${grow}` : String(index + 1);
  }

  function syncItems(): void {
    ensureGrows();
    const existing = Array.from(preview.children) as HTMLButtonElement[];
    for (let index = existing.length - 1; index >= params.itemCount; index -= 1) {
      existing[index]?.remove();
    }
    for (let index = existing.length; index < params.itemCount; index += 1) {
      const item = document.createElement("button");
      item.type = "button";
      item.style.cssText = ITEM_BASE_STYLE;
      item.animate(
        [
          { opacity: 0, transform: "scale(0.7)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: 260, easing: "cubic-bezier(0.34,1.56,0.64,1)" },
      );
      item.addEventListener("click", () => {
        grows[index] = ((grows[index] ?? 0) + 1) % 4;
        item.animate(
          [
            { transform: "scale(0.94)" },
            { transform: "scale(1.03)" },
            { transform: "scale(1)" },
          ],
          { duration: 260, easing: "cubic-bezier(0.34,1.56,0.64,1)" },
        );
        applyState();
      });
      item.addEventListener("pointerenter", () => {
        item.style.boxShadow = "0 4px 14px rgba(0,0,0,0.22)";
        item.style.transform = "translateY(-2px)";
      });
      item.addEventListener("pointerleave", () => {
        item.style.boxShadow = "none";
        item.style.transform = "none";
      });
      preview.appendChild(item);
    }
  }

  function applyState(): void {
    syncItems();
    preview.style.display = "flex";
    preview.style.flexDirection = params.flexDirection;
    preview.style.justifyContent = params.justifyContent;
    preview.style.alignItems = params.alignItems;
    preview.style.flexWrap = params.flexWrap;
    preview.style.transition = "gap 300ms cubic-bezier(0.22,1,0.36,1)";
    preview.style.gap = `${params.gap}px`;
    (Array.from(preview.children) as HTMLButtonElement[]).forEach((item, index) => {
      const grow = grows[index] ?? 0;
      item.textContent = itemLabel(index);
      item.setAttribute(
        "aria-label",
        `Item ${index + 1}, flex-grow ${grow}, click to change flex-grow`,
      );
      item.style.background = ITEM_COLORS[index % ITEM_COLORS.length] ?? "#3ea6ff";
      item.style.flexGrow = String(grow);
    });
    renderCode();
  }

  function applyParams(next: FlexboxParams): void {
    params = next;
    directionSelect.setValue(params.flexDirection);
    justifySelect.setValue(params.justifyContent);
    alignSelect.setValue(params.alignItems);
    wrapSegment.setValue(params.flexWrap);
    gapCard.setValue(params.gap);
    countCard.setValue(params.itemCount);
    applyState();
  }

  return {
    id: "flexbox",
    title: "Flexbox playground",
    mount(container, incoming) {
      params = asFlexboxParams(incoming);

      const stage = document.createElement("div");
      stage.className = "ll-stage";
      preview = document.createElement("div");
      preview.style.minHeight = "180px";
      preview.style.padding = "14px";
      stage.appendChild(preview);

      directionSelect = selectCard("flex-direction", DIRECTIONS, params.flexDirection, (v) => {
        params = { ...params, flexDirection: v as FlexboxParams["flexDirection"] };
        applyState();
      });
      justifySelect = selectCard("justify-content", JUSTIFY, params.justifyContent, (v) => {
        params = { ...params, justifyContent: v as FlexboxParams["justifyContent"] };
        applyState();
      });
      alignSelect = selectCard("align-items", ALIGN, params.alignItems, (v) => {
        params = { ...params, alignItems: v as FlexboxParams["alignItems"] };
        applyState();
      });
      wrapSegment = segmentedControl(
        "flex-wrap",
        WRAP.map((value) => ({ label: value, value })),
        params.flexWrap,
        (v) => {
          params = { ...params, flexWrap: v as FlexboxParams["flexWrap"] };
          applyState();
        },
      );
      gapCard = parameterCard(
        "gap",
        0,
        48,
        1,
        params.gap,
        (v) => `${Math.round(v)}px`,
        (v) => {
          params = { ...params, gap: Math.round(v) };
          applyState();
        },
      );
      countCard = parameterCard(
        "items",
        2,
        8,
        1,
        params.itemCount,
        (v) => String(Math.round(v)),
        (v) => {
          params = { ...params, itemCount: Math.round(v) };
          applyState();
        },
      );

      codeEl = document.createElement("pre");
      codeEl.className = "ll-code";

      copyButton = actionButton("Copy CSS", () => {
        void navigator.clipboard
          .writeText(cssText())
          .then(() => {
            copyButton.textContent = "✓ Copied";
            copyButton.classList.add("success");
            window.clearTimeout(copyResetTimer);
            copyResetTimer = window.setTimeout(() => {
              copyButton.textContent = "Copy CSS";
              copyButton.classList.remove("success");
            }, 1600);
          })
          .catch(() => undefined);
      });

      const hint = document.createElement("span");
      hint.textContent = "Click an item to cycle its flex-grow";
      hint.style.cssText = "font-size:1.1rem;color:inherit;opacity:0.65;";

      container.append(
        stage,
        parameterGrid(
          directionSelect.root,
          justifySelect.root,
          alignSelect.root,
          wrapSegment.root,
          gapCard.root,
          countCard.root,
        ),
        codeEl,
        controlsRow(copyButton, hint),
      );

      applyState();
    },
    update(incoming) {
      applyParams(asFlexboxParams(incoming));
    },
    setTheme() {},
    destroy() {
      window.clearTimeout(copyResetTimer);
    },
  };
}
