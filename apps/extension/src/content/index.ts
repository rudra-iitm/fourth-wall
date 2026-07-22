console.log("[Fourthwall] content script loaded on", location.href);

void chrome.runtime.sendMessage({ type: "PING" }).then((response) => {
  if (response?.type === "PONG") {
    console.log("[Fourthwall] background responded at", response.at);
  }
});
