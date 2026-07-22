import { useEffect, useState } from "react";
import { getSettings, setSettings } from "../shared/settings";
import type { DemoId, Settings } from "../shared/protocol";

const DEMOS: Array<{ id: DemoId; label: string; sub: string }> = [
  { id: "studio-html", label: "Theme Studio", sub: "single-file HTML" },
  { id: "showcase-tree", label: "Component Tree", sub: "code-free JSON" },
];

export function App() {
  const [settings, setLocal] = useState<Settings | null>(null);

  useEffect(() => {
    void getSettings().then(setLocal);
  }, []);

  const update = async (patch: Partial<Settings>) => {
    setLocal((prev) => (prev ? { ...prev, ...patch } : prev));
    const next = await setSettings(patch);
    setLocal(next);
  };

  return (
    <main className="popup">
      <header className="pop-head">
        <span className="pop-dot" aria-hidden="true" />
        <div>
          <h1>Live Preview</h1>
          <p className="pop-sub">Interactive demos on YouTube</p>
        </div>
      </header>

      <div className="pop-body" aria-busy={settings === null}>
        <Toggle
          label="Show preview panel"
          hint="Injects into the watch page"
          checked={settings?.enabled ?? true}
          disabled={settings === null}
          onChange={(v) => void update({ enabled: v })}
        />
        <Toggle
          label="Start collapsed"
          hint="Open panels minimized"
          checked={settings?.collapsed ?? false}
          disabled={settings === null || !settings.enabled}
          onChange={(v) => void update({ collapsed: v })}
        />

        <div className="section" data-disabled={settings === null || !settings.enabled}>
          <span className="section-label">Preview runtime</span>
          <div className="segmented" role="radiogroup" aria-label="Preview runtime">
            {DEMOS.map((d) => (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={settings?.demo === d.id}
                className="seg"
                disabled={settings === null || !settings.enabled}
                onClick={() => void update({ demo: d.id })}
              >
                <span className="seg-label">{d.label}</span>
                <span className="seg-sub">{d.sub}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <footer className="pop-foot">
        Open a{" "}
        <a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" target="_blank" rel="noreferrer">
          watch page
        </a>{" "}
        to see it.
      </footer>
    </main>
  );
}

interface ToggleProps {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}

function Toggle({ label, hint, checked, disabled, onChange }: ToggleProps) {
  return (
    <label className="row" data-disabled={disabled}>
      <span className="row-text">
        <span className="row-label">{label}</span>
        <span className="row-hint">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="switch"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="knob" />
      </button>
    </label>
  );
}
