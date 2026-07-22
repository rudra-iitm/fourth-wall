import { useCallback, useMemo, useState, type CSSProperties } from "react";
import { bridge } from "./bridge";
import type { VideoContext } from "../shared/protocol";

interface PreviewProps {
  video: VideoContext | null;
}

interface Preset {
  name: string;
  hue: number;
  radius: number;
  elevation: number;
}

const PRESETS: readonly Preset[] = [
  { name: "Calm", hue: 255, radius: 18, elevation: 10 },
  { name: "Bold", hue: 12, radius: 8, elevation: 20 },
  { name: "Fresh", hue: 158, radius: 24, elevation: 14 },
];

export default function Preview({ video }: PreviewProps) {
  const [hue, setHue] = useState(PRESETS[0]!.hue);
  const [radius, setRadius] = useState(PRESETS[0]!.radius);
  const [elevation, setElevation] = useState(PRESETS[0]!.elevation);
  const [active, setActive] = useState<string>(PRESETS[0]!.name);
  const [copied, setCopied] = useState(false);

  const applyPreset = useCallback((preset: Preset) => {
    setActive(preset.name);
    setHue(preset.hue);
    setRadius(preset.radius);
    setElevation(preset.elevation);
  }, []);

  const markCustom = useCallback(() => setActive("Custom"), []);

  const cssSnippet = useMemo(
    () =>
      `border-radius: ${radius}px;\nbackground: hsl(${hue} 85% 60%);\nbox-shadow: 0 ${elevation}px ${elevation * 2}px hsl(${hue} 60% 50% / .35);`,
    [hue, radius, elevation],
  );

  const copy = useCallback(() => {
    void navigator.clipboard?.writeText(cssSnippet).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }, [cssSnippet]);

  const studioStyle = {
    "--h": String(hue),
    "--r": `${radius}px`,
    "--e": String(elevation),
  } as CSSProperties;

  return (
    <div className="studio" style={studioStyle}>
      <div className="context">
        <span className="context-dot" aria-hidden="true" />
        <span className="context-text">
          {video?.title ? `Tuned while watching “${truncate(video.title, 42)}”` : "Live component playground"}
        </span>
      </div>

      <div className="stage">
        <article className="demo-card" aria-label="Live preview card">
          <div className="demo-badge">Preview</div>
          <h3 className="demo-title">Ship it faster</h3>
          <p className="demo-copy">
            Every control updates this card in real time — no rebuild, no reload.
          </p>
          <button type="button" className="demo-cta" onClick={copy}>
            {copied ? "Copied CSS ✓" : "Copy the CSS"}
          </button>
        </article>
      </div>

      <div className="controls">
        <div className="presets" role="group" aria-label="Presets">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className="chip"
              aria-pressed={active === preset.name}
              onClick={() => applyPreset(preset)}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <Slider
          label="Accent"
          min={0}
          max={360}
          value={hue}
          onChange={(v) => {
            setHue(v);
            markCustom();
          }}
          format={(v) => `${v}°`}
        />
        <Slider
          label="Radius"
          min={0}
          max={28}
          value={radius}
          onChange={(v) => {
            setRadius(v);
            markCustom();
          }}
          format={(v) => `${v}px`}
        />
        <Slider
          label="Elevation"
          min={0}
          max={24}
          value={elevation}
          onChange={(v) => {
            setElevation(v);
            markCustom();
          }}
          format={(v) => `${v}`}
        />
      </div>

      <footer className="studio-foot">
        <button
          type="button"
          className="link"
          onClick={() => bridge.openUrl("https://developer.chrome.com/docs/extensions")}
        >
          How this works ↗
        </button>
      </footer>
    </div>
  );
}

interface SliderProps {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
}

function Slider({ label, min, max, value, onChange, format }: SliderProps) {
  const id = `sl-${label.toLowerCase()}`;
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="slider">
      <label className="slider-head" htmlFor={id}>
        <span>{label}</span>
        <span className="slider-val">{format(value)}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        style={{ "--pct": `${pct}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
