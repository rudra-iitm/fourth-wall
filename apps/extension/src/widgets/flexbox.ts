import type { FlexboxParams, Theme, WidgetParams } from "../shared/spec.js";
import { actionButton, controlsRow, selectField, sliderField, type SelectField, type SliderField } from "./controls.js";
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

const ITEM_COLORS = ["#3ea6ff", "#ff6d3f", "#2ba640", "#b56cf0", "#f0b400", "#48c2c5", "#e5619b", "#8ab4f8"];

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
  let directionSelect: SelectField;
  let justifySelect: SelectField;
  let alignSelect: SelectField;
  let wrapSelect: SelectField;
  let gapSlider: SliderField;
  let countSlider: SliderField;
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

  function renderPreview(): void {
    ensureGrows();
    preview.style.display = "flex";
    preview.style.flexDirection = params.flexDirection;
    preview.style.justifyContent = params.justifyContent;
    preview.style.alignItems = params.alignItems;
    preview.style.flexWrap = params.flexWrap;
    preview.style.gap = `${params.gap}px`;
    preview.replaceChildren();
    for (let index = 0; index < params.itemCount; index += 1) {
      const item = document.createElement("button");
      item.type = "button";
      const grow = grows[index] ?? 0;
      item.textContent = grow > 0 ? `${index + 1} · grow ${grow}` : String(index + 1);
      item.setAttribute(
        "aria-label",
        `Item ${index + 1}, flex-grow ${grow}, click to change flex-grow`,
      );
      item.style.cssText = [
        "font: 500 1.2rem 'Roboto', sans-serif",
        "border: none",
        "border-radius: 6px",
        "color: #0f0f0f",
        "padding: 14px 12px",
        "min-width: 52px",
        "min-height: 40px",
        "cursor: pointer",
        `background: ${ITEM_COLORS[index % ITEM_COLORS.length]}`,
        `flex-grow: ${grow}`,
      ].join(";");
      item.addEventListener("click", () => {
        grows[index] = ((grows[index] ?? 0) + 1) % 4;
        renderPreview();
      });
      preview.appendChild(item);
    }
    codeEl.textContent = cssText();
  }

  function applyParams(next: FlexboxParams): void {
    params = next;
    directionSelect.setValue(params.flexDirection);
    justifySelect.setValue(params.justifyContent);
    alignSelect.setValue(params.alignItems);
    wrapSelect.setValue(params.flexWrap);
    gapSlider.setValue(params.gap);
    countSlider.setValue(params.itemCount);
    renderPreview();
  }

  return {
    id: "flexbox",
    title: "Flexbox playground",
    mount(container, incoming, _theme: Theme) {
      params = asFlexboxParams(incoming);

      const stage = document.createElement("div");
      stage.className = "ll-stage";
      preview = document.createElement("div");
      preview.style.minHeight = "150px";
      preview.style.padding = "12px";
      stage.appendChild(preview);

      directionSelect = selectField("flex-direction", DIRECTIONS, params.flexDirection, (v) => {
        params = { ...params, flexDirection: v as FlexboxParams["flexDirection"] };
        renderPreview();
      });
      justifySelect = selectField("justify-content", JUSTIFY, params.justifyContent, (v) => {
        params = { ...params, justifyContent: v as FlexboxParams["justifyContent"] };
        renderPreview();
      });
      alignSelect = selectField("align-items", ALIGN, params.alignItems, (v) => {
        params = { ...params, alignItems: v as FlexboxParams["alignItems"] };
        renderPreview();
      });
      wrapSelect = selectField("flex-wrap", WRAP, params.flexWrap, (v) => {
        params = { ...params, flexWrap: v as FlexboxParams["flexWrap"] };
        renderPreview();
      });
      gapSlider = sliderField(
        "gap",
        0,
        48,
        1,
        params.gap,
        (v) => `${Math.round(v)}px`,
        (v) => {
          params = { ...params, gap: Math.round(v) };
          renderPreview();
        },
      );
      countSlider = sliderField(
        "items",
        2,
        8,
        1,
        params.itemCount,
        (v) => String(Math.round(v)),
        (v) => {
          params = { ...params, itemCount: Math.round(v) };
          renderPreview();
        },
      );

      codeEl = document.createElement("pre");
      codeEl.className = "ll-code";

      copyButton = actionButton("Copy CSS", () => {
        void navigator.clipboard
          .writeText(cssText())
          .then(() => {
            copyButton.textContent = "Copied";
            window.clearTimeout(copyResetTimer);
            copyResetTimer = window.setTimeout(() => {
              copyButton.textContent = "Copy CSS";
            }, 1500);
          })
          .catch(() => undefined);
      });

      const hint = document.createElement("span");
      hint.className = "caption";
      hint.textContent = "Click an item to cycle its flex-grow";
      hint.style.cssText = "font-size:1.1rem;color:inherit;opacity:0.7;";

      container.append(
        stage,
        controlsRow(directionSelect.root, justifySelect.root, wrapSelect.root),
        controlsRow(alignSelect.root, gapSlider.root, countSlider.root),
        codeEl,
        controlsRow(copyButton, hint),
      );

      renderPreview();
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
