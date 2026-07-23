import { FourthwallController } from "./controller.js";

const FLAG = "__fourthwallInjected__";
type Flagged = typeof window & { [FLAG]?: boolean };

function bootstrap(): void {
  const w = window as Flagged;
  if (w[FLAG]) return;
  if (window.top !== window.self) return;
  w[FLAG] = true;

  const controller = new FourthwallController();
  void controller.start();

  window.addEventListener("pagehide", () => controller.dispose(), { once: true });
}

bootstrap();
