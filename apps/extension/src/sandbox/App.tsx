import { useLayoutEffect, useSyncExternalStore } from "react";
import { bridge } from "./bridge";
import { ErrorBoundary } from "./ErrorBoundary";
import { RuntimeHost } from "./RuntimeHost";

export function App() {
  const state = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  return (
    <div className="app" data-theme={state.theme}>
      <ErrorBoundary onError={(message) => bridge.reportError(message)}>
        {/* epoch key lets the host force a clean remount via host/reload */}
        <RuntimeHost key={state.epoch} />
      </ErrorBoundary>
    </div>
  );
}
