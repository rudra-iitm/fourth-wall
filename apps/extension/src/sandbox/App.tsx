import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { bridge } from "./bridge";
import { ErrorBoundary } from "./ErrorBoundary";

const Preview = lazy(() => import("./Preview"));

export function App() {
  const state = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot);
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let frame = 0;
    let last = -1;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const h = Math.round(entry.target.scrollHeight);
        if (h !== last && h > 0) {
          last = h;
          bridge.reportHeight(h);
        }
      });
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="app" ref={rootRef} data-init={state.initialized}>
      <ErrorBoundary onError={(message) => bridge.reportError(message)}>
        <Suspense fallback={<PreviewFallback />}>
          <Preview key={state.epoch} video={state.video} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

function PreviewFallback() {
  return (
    <div className="boot" role="status" aria-label="Loading demo">
      <span className="boot-spinner" aria-hidden="true" />
    </div>
  );
}
