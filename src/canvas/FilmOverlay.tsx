import { useMemo } from "react";
import { Path, Rect } from "react-konva";

const GRAIN_SIZE = 256;
let grain: HTMLCanvasElement | null = null;

/** Repeatable random numbers in 0–1, so dust stays put and exports match the editor. */
function randomFrom(seed: string) {
  let r = 2166136261;
  for (const c of seed) r = Math.imul(r ^ c.charCodeAt(0), 16777619);
  r = r || 1;
  return () => {
    r ^= r << 13;
    r ^= r >>> 17;
    r ^= r << 5;
    return (r >>> 0) / 4294967296;
  };
}

/** One tile of grain: light and dark specks with a hint of colour. */
function grainTile(): HTMLCanvasElement {
  if (grain) return grain;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = GRAIN_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const tile = ctx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  const random = randomFrom("grain");
  for (let i = 0; i < tile.data.length; i += 4) {
    const v = random() + random() - 1;
    const tint = (random() - 0.5) * 110;
    const level = v > 0 ? 200 : 55;
    tile.data[i] = level + tint;
    tile.data[i + 1] = level;
    tile.data[i + 2] = level - tint;
    tile.data[i + 3] = Math.abs(v) * 62;
  }
  ctx.putImageData(tile, 0, 0);
  grain = canvas;
  return canvas;
}

/** Short hairs and specks as one path, more of them on a bigger frame. */
function dustPath(seed: string, w: number, h: number): string {
  const random = randomFrom(seed);
  const n = Math.min(24, Math.max(4, Math.round((w * h) / 60000)));
  let d = "";
  for (let i = 0; i < n; i++) {
    const x = random() * w;
    const y = random() * h;
    const angle = random() * Math.PI * 2;
    const length = i % 5 === 0 ? 26 : 4;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}q${(8 * Math.cos(angle)).toFixed(1)} 3 ${(length * Math.cos(angle)).toFixed(1)} ${(length * Math.sin(angle)).toFixed(1)}`;
  }
  return d;
}

const quiet = { listening: false, perfectDrawEnabled: false } as const;

/** The part of the film look that belongs to the frame, not the photo: soft corners, grain and dust. */
export function FilmOverlay({ id, w, h }: { id: string; w: number; h: number }) {
  const dust = useMemo(() => dustPath(id, w, h), [id, w, h]);
  const centre = { x: w / 2, y: h / 2 };
  return (
    <>
      <Rect
        width={w} height={h}
        fillRadialGradientStartPoint={centre} fillRadialGradientEndPoint={centre}
        fillRadialGradientStartRadius={0} fillRadialGradientEndRadius={Math.hypot(w, h) / 2}
        fillRadialGradientColorStops={[0, "rgba(0,0,0,0)", 0.5, "rgba(0,0,0,0.02)", 1, "rgba(0,0,0,0.16)"]}
        {...quiet}
      />
      <Rect width={w} height={h} fillPatternImage={grainTile() as unknown as HTMLImageElement} fillPatternRepeat="repeat" {...quiet} />
      <Path data={dust} stroke="rgba(255,248,236,0.5)" strokeWidth={1.8} lineCap="round" {...quiet} />
    </>
  );
}
