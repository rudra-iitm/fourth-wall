
import { InjectionController } from "./controller";

const FLAG = "__fwYtPreviewInjected__";
type Flagged = typeof window & { [FLAG]?: boolean };

function bootstrap(): void {
  const w = window as Flagged;
  if (w[FLAG]) return;
  if (window.top !== window.self) return;
  w[FLAG] = true;

  const controller = new InjectionController();
  void controller.start();

  window.addEventListener("pagehide", () => controller.dispose(), { once: true });
}

bootstrap();
