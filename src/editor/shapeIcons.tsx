import type { Icon } from "./Tool";

/** The shapes you can add, drawn filled so each one shows its outline. */
const glyph = (d: React.ReactNode): Icon =>
  function ShapeGlyph() {
    return (
      <svg width="30" height="30" viewBox="0 0 30 30" fill="currentColor" aria-hidden>
        {d}
      </svg>
    );
  };

export const RectGlyph = glyph(<rect y="3" width="30" height="24" />);
export const RoundedGlyph = glyph(<rect y="2" x="1" width="28" height="26" rx="7" />);
export const OvalGlyph = glyph(<ellipse cx="15" cy="15" rx="12.5" ry="15" />);
export const ArchGlyph = glyph(<path d="M3 30V12a12 12 0 0 1 24 0V30Z" />);
export const LineGlyph = glyph(<rect x="4" y="13.5" width="22" height="3" rx="1.5" />);
