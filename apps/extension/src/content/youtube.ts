import type { Theme } from "../shared/spec.js";

export function isWatchUrl(url: string = location.href): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname.endsWith("youtube.com") &&
      parsed.pathname === "/watch" &&
      parsed.searchParams.has("v")
    );
  } catch {
    return false;
  }
}

export function currentVideoId(): string | null {
  try {
    return new URL(location.href).searchParams.get("v");
  } catch {
    return null;
  }
}

export function currentTheme(): Theme {
  return document.documentElement.hasAttribute("dark") ? "dark" : "light";
}

export function getWatchFlexy(): HTMLElement | null {
  return document.querySelector<HTMLElement>("ytd-watch-flexy");
}

export function getVideoElement(): HTMLVideoElement | null {
  return document.querySelector<HTMLVideoElement>("video.html5-main-video, #movie_player video");
}

export function getVideoTitle(): string | null {
  const el = document.querySelector<HTMLElement>(
    "ytd-watch-metadata #title h1, h1.ytd-watch-metadata, #title h1 yt-formatted-string",
  );
  return el?.textContent?.trim() || null;
}

const injectionAnchors: Array<{ selector: string; position: "before" | "after" | "append" }> = [
  { selector: "ytd-watch-flexy #below ytd-comments#comments", position: "before" },
  { selector: "ytd-watch-flexy #below #comments", position: "before" },
  { selector: "ytd-watch-flexy #below ytd-watch-metadata", position: "after" },
  { selector: "ytd-watch-flexy #below", position: "append" },
];

export interface InjectionPoint {
  parent: HTMLElement;
  anchor: HTMLElement | null;
}

export function resolveInjectionPoint(): InjectionPoint | null {
  for (const { selector, position } of injectionAnchors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el?.parentElement) continue;
    if (position === "before") return { parent: el.parentElement, anchor: el };
    if (position === "after")
      return { parent: el.parentElement, anchor: (el.nextElementSibling as HTMLElement) ?? null };
    return { parent: el, anchor: null };
  }
  return null;
}

export function isImmersive(): boolean {
  const flexy = getWatchFlexy();
  if (!flexy) return Boolean(document.fullscreenElement);
  return flexy.hasAttribute("fullscreen") || document.fullscreenElement !== null;
}

export function onSpaNavigation(handler: () => void): () => void {
  const events = ["yt-navigate-finish", "yt-page-data-updated"];
  for (const name of events) document.addEventListener(name, handler);
  return () => {
    for (const name of events) document.removeEventListener(name, handler);
  };
}

export function onThemeChange(handler: (theme: Theme) => void): () => void {
  const observer = new MutationObserver(() => handler(currentTheme()));
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["dark"],
  });
  return () => observer.disconnect();
}
