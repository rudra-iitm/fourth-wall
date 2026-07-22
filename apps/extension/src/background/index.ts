// Background service worker (Manifest V3).
// Runs in the extension's own context; has access to the full chrome.* API.

chrome.runtime.onInstalled.addListener((details) => {
  console.log(`[Fourthwall] installed: ${details.reason}`);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "PING") {
    sendResponse({ type: "PONG", at: Date.now() });
  }
  // Return true to keep the message channel open for async responses.
  return true;
});
