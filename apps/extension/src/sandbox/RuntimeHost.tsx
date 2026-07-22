import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bridge } from "./bridge";
import { createRegistry } from "../runtime";
import type { RuntimeEvent, RuntimeHandle } from "../runtime";
import { parseArtifact } from "../shared/artifact-parse";
import type { Artifact } from "../shared/artifact";

type Status =
  | { kind: "empty" }
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "error"; message: string }
  | { kind: "unavailable"; label: string };

export function RuntimeHost() {
  const state = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot);
  const registry = useMemo(() => createRegistry(), []);
  const surfaceRef = useRef<HTMLDivElement>(null);

  const handleRef = useRef<RuntimeHandle | null>(null);
  const currentRef = useRef<{ runtimeId: string; artifactId: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [status, setStatus] = useState<Status>({ kind: "empty" });
  const [height, setHeight] = useState<number | null>(null);

  // Runtime → host events. Height doubles as the panel-sizing signal.
  const onEvent = useCallback((event: RuntimeEvent) => {
    switch (event.type) {
      case "ready":
        setStatus({ kind: "ready" });
        break;
      case "height":
        setHeight(event.px);
        bridge.reportHeight(event.px);
        break;
      case "error":
        setStatus({ kind: "error", message: event.message });
        bridge.reportError(event.message);
        break;
      case "open-url":
        bridge.openUrl(event.url);
        break;
      case "log":
        break;
    }
  }, []);

  const disposeCurrent = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    handleRef.current?.dispose();
    handleRef.current = null;
    currentRef.current = null;
  }, []);

  // (Re)render whenever a new full artifact arrives.
  useEffect(() => {
    if (state.artifactRaw === null) {
      disposeCurrent();
      setStatus({ kind: "empty" });
      return;
    }

    const parsed = parseArtifact(state.artifactRaw);
    if (!parsed.ok) {
      disposeCurrent();
      setStatus({ kind: "error", message: parsed.errors.join("; ") });
      return;
    }
    const artifact: Artifact = parsed.artifact;

    const selection = registry.select(artifact);
    if (!selection) {
      disposeCurrent();
      setStatus({ kind: "error", message: `No runtime for kind "${artifact.kind}"` });
      return;
    }
    if (!selection.available) {
      disposeCurrent();
      setStatus({ kind: "unavailable", label: selection.runtime.label });
      return;
    }

    const surface = surfaceRef.current;
    if (!surface) return;

    // Same engine + same artifact identity → hot update in place.
    const cur = currentRef.current;
    if (handleRef.current && cur && cur.runtimeId === selection.runtime.id && cur.artifactId === artifact.id) {
      void handleRef.current.update(artifact);
      return;
    }

    // Otherwise mount fresh (guarding against async races).
    disposeCurrent();
    setStatus({ kind: "loading" });
    setHeight(null);
    const controller = new AbortController();
    abortRef.current = controller;
    let cancelled = false;

    void selection.runtime
      .mount(artifact, {
        container: surface,
        theme: state.theme,
        emit: onEvent,
        signal: controller.signal,
      })
      .then((handle) => {
        if (cancelled || controller.signal.aborted) {
          handle.dispose();
          return;
        }
        handleRef.current = handle;
        currentRef.current = { runtimeId: selection.runtime.id, artifactId: artifact.id };
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Runtime failed to mount";
        setStatus({ kind: "error", message });
        bridge.reportError(message);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.artifactSeq, registry, onEvent, disposeCurrent]);

  useEffect(() => {
    handleRef.current?.setTheme(state.theme);
  }, [state.theme]);

  useEffect(() => {
    const off = bridge.onPatch((patch) => {
      void handleRef.current?.applyPatch(patch);
    });
    return off;
  }, []);

  useEffect(() => () => disposeCurrent(), [disposeCurrent]);

  return (
    <div className="runtime-host">
      <div
        ref={surfaceRef}
        className="runtime-surface"
        style={{ minHeight: height ? `${height}px` : "260px" }}
        data-theme={state.theme}
      />
      {status.kind !== "ready" && <Overlay status={status} />}
    </div>
  );
}

function Overlay({ status }: { status: Status }) {
  if (status.kind === "loading" || status.kind === "empty") {
    return (
      <div className="rt-overlay" role="status" aria-label="Loading">
        <span className="rt-spinner" aria-hidden="true" />
      </div>
    );
  }
  if (status.kind === "unavailable") {
    return (
      <div className="rt-overlay rt-msg" role="status">
        <p className="rt-msg-title">Runtime not enabled</p>
        <p className="rt-msg-sub">{status.label}</p>
      </div>
    );
  }
  if (status.kind === "error") {
    return (
      <div className="rt-overlay rt-msg" role="alert">
        <p className="rt-msg-title">Couldn’t render this artifact</p>
        <p className="rt-msg-sub">{status.message}</p>
      </div>
    );
  }
  return null;
}
