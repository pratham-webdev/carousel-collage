import { BookmarkPlus, Check, Gauge, SunMoon } from "lucide-react";
import { setTheme, useTheme } from "../ui/theme";
import { DropUp } from "./DropUp";

/** Settings, from the bottom bar: light or dark, save as template, the performance overlay. */
export function SettingsMenu({ onClose, onSaveTemplate, showPerf, togglePerf }: {
  onClose: () => void; onSaveTemplate: () => void; showPerf: boolean; togglePerf: () => void;
}) {
  const theme = useTheme();
  return (
    <DropUp title="Settings" onClose={onClose}>
      <div className="more-menu">
        <div className="more-row">
          <SunMoon size={20} aria-hidden />
          <div className="seg seg-3" role="radiogroup" aria-label="Appearance">
            {(["system", "light", "dark"] as const).map((t) => (
              <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? "on" : ""} onClick={() => setTheme(t)}>
                {{ system: "Auto", light: "Light", dark: "Dark" }[t]}
              </button>
            ))}
          </div>
        </div>
        <button
          className="more-item"
          onClick={() => {
            onClose();
            onSaveTemplate();
          }}
        >
          <BookmarkPlus size={20} aria-hidden />
          Save as template
        </button>
        <button className="more-item" aria-pressed={showPerf} onClick={togglePerf}>
          <Gauge size={20} aria-hidden />
          Performance overlay
          {showPerf && <Check size={18} className="more-check" aria-hidden />}
        </button>
      </div>
    </DropUp>
  );
}
