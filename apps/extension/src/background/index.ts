chrome.runtime.onInstalled.addListener((details) => {
  console.log(`[Fourthwall] installed: ${details.reason}`);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "PING") {
    sendResponse({ type: "PONG", at: Date.now() });
  }
  
  return true;
});
