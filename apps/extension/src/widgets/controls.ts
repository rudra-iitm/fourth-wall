export interface SliderField {
  root: HTMLElement;
  input: HTMLInputElement;
  setValue(value: number): void;
}

export function sliderField(
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
  format: (value: number) => string,
  onInput: (value: number) => void,
): SliderField {
  const root = document.createElement("label");
  root.className = "ll-field";
  const caption = document.createElement("span");
  const captionLabel = document.createTextNode(`${label}: `);
  const valueBadge = document.createElement("b");
  caption.append(captionLabel, valueBadge);
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.setAttribute("aria-label", label);
  const render = (current: number, animate: boolean) => {
    valueBadge.textContent = format(current);
    const fill = max === min ? 0 : ((current - min) / (max - min)) * 100;
    input.style.setProperty("--fw-fill", `${fill}%`);
    if (animate) {
      valueBadge.classList.remove("bump");
      void valueBadge.offsetWidth;
      valueBadge.classList.add("bump");
    }
  };
  input.addEventListener("input", () => {
    const parsed = Number.parseFloat(input.value);
    render(parsed, true);
    onInput(parsed);
  });
  render(value, false);
  root.append(caption, input);
  return {
    root,
    input,
    setValue(next: number) {
      input.value = String(next);
      render(next, true);
    },
  };
}

export interface SelectField {
  root: HTMLElement;
  select: HTMLSelectElement;
  setValue(value: string): void;
}

export function selectField(
  label: string,
  options: readonly string[],
  value: string,
  onChange: (value: string) => void,
): SelectField {
  const root = document.createElement("label");
  root.className = "ll-field";
  const caption = document.createElement("span");
  caption.textContent = label;
  const select = document.createElement("select");
  select.setAttribute("aria-label", label);
  for (const option of options) {
    const el = document.createElement("option");
    el.value = option;
    el.textContent = option;
    select.appendChild(el);
  }
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  root.append(caption, select);
  return {
    root,
    select,
    setValue(next: string) {
      select.value = next;
    },
  };
}

export function actionButton(
  label: string,
  onClick: () => void,
  primary = false,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = primary ? "ll-btn primary" : "ll-btn";
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

export function readout(initial: string): HTMLElement {
  const el = document.createElement("span");
  el.className = "ll-readout";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.textContent = initial;
  return el;
}

export function controlsRow(...children: HTMLElement[]): HTMLElement {
  const row = document.createElement("div");
  row.className = "ll-controls";
  row.append(...children);
  return row;
}
