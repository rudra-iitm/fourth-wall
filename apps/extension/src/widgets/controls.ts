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

export function controlsRow(...children: HTMLElement[]): HTMLElement {
  const row = document.createElement("div");
  row.className = "ll-controls";
  row.append(...children);
  return row;
}
