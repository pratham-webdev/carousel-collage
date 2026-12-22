/** Hue in degrees (0–360), saturation and brightness from 0 to 1: what the colour picker's controls move. */
export type Hsv = { h: number; s: number; v: number };

/** A full `#rrggbb` colour, the only form the pickers store. */
export const HEX = /^#[0-9a-f]{6}$/i;

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (v === r) h = (g - b) / d;
    else if (v === g) h = 2 + (b - r) / d;
    else h = 4 + (r - g) / d;
  }
  return { h: (h * 60 + 360) % 360, s: v > 0 ? d / v : 0, v };
}

/** What someone typed as a full `#rrggbb` colour, or null. Takes `#abc` and a missing `#` too. */
export function parseHex(text: string): string | null {
  const t = text.trim().replace(/^#/, "").toLowerCase();
  const full = /^[0-9a-f]{3}$/.test(t) ? [...t].map((c) => c + c).join("") : t;
  return HEX.test(`#${full}`) ? `#${full}` : null;
}
