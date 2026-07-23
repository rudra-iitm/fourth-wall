import { LiveLearnController } from "./controller.js";

const FLAG = "__liveLearnInjected__";
type Flagged = typeof window & { [FLAG]?: boolean };

function bootstrap(): void {
  const w = window as Flagged;
  if (w[FLAG]) return;
  if (window.top !== window.self) return;
  w[FLAG] = true;

  const controller = new LiveLearnController();
  void controller.start();

  window.addEventListener("pagehide", () => controller.dispose(), { once: true });
}

bootstrap();
