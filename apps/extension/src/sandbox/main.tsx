import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { bridge } from "./bridge";
import "./styles.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Sandbox root #root missing");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

requestAnimationFrame(() => bridge.announceReady());
