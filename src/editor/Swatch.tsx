/** One round colour button in a radio group. */
export function Swatch({ color, name, on, onPick }: {
  color: string;
  /** Spoken name; the colour code if it has none. */
  name?: string;
  on: boolean;
  onPick: (color: string) => void;
}) {
  return (
    <button
      role="radio"
      aria-checked={on}
      aria-label={name ?? color}
      className={`swatch${on ? " on" : ""}`}
      style={{ background: color }}
      onClick={() => onPick(color)}
    />
  );
}
