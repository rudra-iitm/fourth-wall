
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  type RuntimeRequest,
  type RuntimeResponse,
  type Settings,
} from "../shared/protocol";
import { getDemoArtifact } from "../shared/demos";

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(SETTINGS_KEY);
  if (!existing[SETTINGS_KEY]) {
    await chrome.storage.sync.set({ [SETTINGS_KEY]: DEFAULT_SETTINGS });
  }
});

async function readSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get(SETTINGS_KEY);
  const value = stored[SETTINGS_KEY] as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(value ?? {}) };
}

chrome.runtime.onMessage.addListener(
  (message: RuntimeRequest, _sender, sendResponse: (r: RuntimeResponse) => void) => {
    handleRequest(message)
      .then(sendResponse)
      .catch((err: unknown) =>
        sendResponse({
          type: "error",
          message: err instanceof Error ? err.message : "Unknown error",
        }),
      );
    return true;
  },
);

async function handleRequest(message: RuntimeRequest): Promise<RuntimeResponse> {
  switch (message.type) {
    case "settings/get":
      return { type: "settings/value", settings: await readSettings() };
    case "artifact/get":
      return { type: "artifact/value", artifact: getDemoArtifact(message.demo, message.video) };
    case "settings/set": {
      const next = { ...(await readSettings()), ...message.patch };
      await chrome.storage.sync.set({ [SETTINGS_KEY]: next });
      return { type: "settings/value", settings: next };
    }
    default:
      return { type: "error", message: "Unknown request" };
  }
}
