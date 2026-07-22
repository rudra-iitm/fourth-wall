// Content script — injected into pages matched in manifest.config.ts.
// Runs in an isolated world but shares the page's DOM.

console.log("[Fourthwall] content script loaded on", location.href);

// Example: ping the background service worker.
void chrome.runtime.sendMessage({ type: "PING" }).then((response) => {
  if (response?.type === "PONG") {
    console.log("[Fourthwall] background responded at", response.at);
  }
});
