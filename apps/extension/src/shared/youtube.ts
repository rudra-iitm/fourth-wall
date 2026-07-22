import type { Theme, VideoContext } from "./protocol";

export const WATCH_PATHNAME = "/watch";

export const SELECTORS = {
  watchFlexy: "ytd-watch-flexy",
  secondaryInner: "#secondary-inner",
  secondary: "#secondary",
  videoTitle: "ytd-watch-metadata #title h1, h1.ytd-watch-metadata",
  channelName: "ytd-watch-metadata #channel-name #text, #owner #channel-name a",
} as const;

export function isWatchUrl(url: string = location.href): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname.endsWith("youtube.com") &&
      parsed.pathname === WATCH_PATHNAME &&
      parsed.searchParams.has("v")
    );
  } catch {
    return false;
  }
}

export function getWatchFlexy(): HTMLElement | null {
  return document.querySelector<HTMLElement>(SELECTORS.watchFlexy);
}

export function getSecondaryInner(): HTMLElement | null {
  return document.querySelector<HTMLElement>(SELECTORS.secondaryInner);
}

export function currentTheme(): Theme {
  return document.documentElement.hasAttribute("dark") ? "dark" : "light";
}

export function isImmersive(): boolean {
  const flexy = getWatchFlexy();
  if (!flexy) return Boolean(document.fullscreenElement);
  return (
    flexy.hasAttribute("fullscreen") ||
    document.fullscreenElement !== null ||
    flexy.hasAttribute("miniplayer-is-active")
  );
}

export function readVideoContext(): VideoContext {
  const url = location.href;
  let videoId: string | null = null;
  try {
    videoId = new URL(url).searchParams.get("v");
  } catch {
    videoId = null;
  }
  const titleEl = document.querySelector<HTMLElement>(SELECTORS.videoTitle);
  const channelEl = document.querySelector<HTMLElement>(SELECTORS.channelName);
  return {
    videoId,
    title: titleEl?.textContent?.trim() ?? null,
    channel: channelEl?.textContent?.trim() ?? null,
    url,
  };
}

export function onSpaNavigation(handler: () => void): () => void {
  const events = ["yt-navigate-finish", "yt-page-data-updated"];
  for (const evt of events) {
    document.addEventListener(evt, handler);
  }
  return () => {
    for (const evt of events) {
      document.removeEventListener(evt, handler);
    }
  };
}
