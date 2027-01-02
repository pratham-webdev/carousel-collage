import { useEditorStore } from "../store/editorStore";
import { Swatch } from "./Swatch";

/** Colours picked with + in this project, newest first, without the ones the menu already has. */
export function useYourColours(has: string[]): string[] {
  const colours = useEditorStore((s) => s.meta.colours);
  return colours?.filter((c) => !has.includes(c)) ?? [];
}

/** A named row of colours. Nothing when there are none. */
export function ColourRow({ label, name, colours, current, onPick }: {
  label: string;
  /** What a screen reader calls the row. */
  name: string;
  colours: string[];
  current?: string;
  onPick: (color: string) => void;
}) {
  if (colours.length === 0) return null;
  return (
    <>
      <div className="dropup-label">{label}</div>
      <div className="swatch-row" role="radiogroup" aria-label={name}>
        {colours.map((c) => (
          <Swatch key={c} color={c} on={c === current} onPick={onPick} />
        ))}
      </div>
    </>
  );
}
