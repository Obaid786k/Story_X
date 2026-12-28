"use client";

import { SIZES, usePrefs, type Prefs, type Theme } from "@/lib/client";
import { Segments } from "../ui";

export function TextSettings() {
  const [prefs, set] = usePrefs();
  const at = SIZES.indexOf(prefs.size);
  return (
    <div className="text-settings">
      <div>
        <span id="size-label">Text size</span>
        <div className="stepper" role="group" aria-labelledby="size-label">
          <button type="button" className="btn" disabled={at <= 0} onClick={() => set({ size: SIZES[at - 1] })} aria-label="Decrease text size">
            <span style={{ fontSize: 16 }}>अ</span>
          </button>
          <span className="steps" aria-hidden>
            {SIZES.map((s, i) => (
              <i key={s} data-on={i <= at || undefined} />
            ))}
          </span>
          <button
            type="button"
            className="btn"
            disabled={at >= SIZES.length - 1}
            onClick={() => set({ size: SIZES[at + 1] })}
            aria-label="Increase text size"
          >
            <span style={{ fontSize: 26, lineHeight: 1 }}>अ</span>
          </button>
        </div>
      </div>
      <div>
        <span>Theme</span>
        <Segments<Theme>
          label="Theme"
          value={prefs.theme}
          onChange={(theme) => set({ theme })}
          options={[
            { value: "day", label: "Day" },
            { value: "dusk", label: "Dusk" },
            { value: "night", label: "Night" },
          ]}
        />
      </div>
      <div>
        <span>Font</span>
        <Segments<Prefs["font"]>
          label="Font"
          value={prefs.font}
          onChange={(font) => set({ font })}
          options={[
            { value: "serif", label: <span style={{ fontFamily: "var(--serif)" }}>Book</span> },
            { value: "sans", label: "Plain" },
          ]}
        />
      </div>
    </div>
  );
}
