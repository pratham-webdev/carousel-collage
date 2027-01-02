import { memo, useLayoutEffect, useRef } from "react";
import { Image as ImageIcon, Shapes } from "lucide-react";
import { fontFamilyStack } from "../canvas/fonts";
import { dateText, drawLook, drawStamp, insideShape, stampLayout } from "../canvas/overlays";
import { usePhotoImage } from "../canvas/PhotoSource";
import { useFontReady } from "../fonts/loadFonts";
import { SLIDE_W } from "../model/geometry";
import { clampFill, fillPlacement } from "../model/photoFit";
import { photoArea } from "../model/shapes";
import type { Background, Element, PhotoFill, PhotoHolder, ShapeElement, TextElement } from "../model/types";
import { wallClock } from "../photos/exifDate";
import { isPhotoLook, lookId } from "../photos/looks";

/** Tile pixels: 40px on screen, sharp on a phone. */
const PX = 96;

type Props = { el: Element; fill?: PhotoFill; background: Background; slide: number };

/** A row's small picture, drawn from what the editor already holds. Drawn again only when its own item changes. */
export const LayerPic = memo(function LayerPic({ el, fill, background, slide }: Props) {
  const behind = background.type === "solid" ? background.color : background.type === "gradient" ? background.stops[0].color : "#888888";
  if (el.kind === "photo") return <Photo el={el} fill={{ blobId: el.blobId, takenAt: el.takenAt, ...el.fit }} />;
  if (el.kind === "photoFrame") return fill ? <Photo el={el} fill={fill} /> : <span className="ly-pic"><ImageIcon size={18} aria-hidden /></span>;
  if (el.kind === "text" && fill) return <Photo el={el} fill={fill} />;
  if (el.kind === "text") return <Words el={el} behind={behind} />;
  if (el.kind === "shape") return <Shape el={el} behind={behind} slide={slide} />;
  return <span className="ly-pic"><Shapes size={18} aria-hidden /></span>;
});

/** The middle of the frame as it is cropped, with its look and date stamp. */
function Photo({ el, fill }: { el: PhotoHolder; fill: PhotoFill }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = isPhotoLook(el.look) ? el.look : undefined;
  const looked = usePhotoImage(look ? lookId(fill.blobId, look) : undefined);
  const plain = usePhotoImage(looked ? undefined : fill.blobId);
  const image = looked ?? plain;
  const { w, h } = photoArea(el);

  useLayoutEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g || !image) return;
    const short = Math.min(w, h);
    const shape = el.kind === "photoFrame" ? el.shape : "rect";
    g.clearRect(0, 0, PX, PX);
    g.save();
    g.scale(PX / short, PX / short);
    g.translate((short - w) / 2, (short - h) / 2);
    g.save();
    if (el.kind === "photoFrame" && el.shape === "circle") {
      g.beginPath();
      g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      g.clip();
    } else if (el.kind === "photoFrame" && el.shape === "path" && el.svgPath) g.clip(new Path2D(el.svgPath));
    const p = fillPlacement(clampFill(fill, w, h, image.width, image.height), w, h, image.width, image.height);
    g.save();
    g.translate(p.x, p.y);
    g.rotate((p.rotation * Math.PI) / 180);
    g.scale(p.scale, p.scale);
    g.imageSmoothingQuality = "high";
    g.drawImage(image, -image.width / 2, -image.height / 2);
    g.restore();
    if (look && looked) drawLook(g, { look, id: el.id, photo: fill.blobId, leak: el.leak, shape, w, h });
    g.restore();
    g.restore();
    if (el.kind === "text" || !el.stamp) return;
    // Placed on the tile's own square, so the date isn't cropped away.
    const text = dateText(fill.takenAt ?? wallClock(Date.now()));
    const place = stampLayout({ x: 0, y: 0, w: short, h: short, rotation: 0 }, "rect", text, insideShape("rect", short, short));
    if (!place) return;
    g.save();
    g.scale(PX / short, PX / short);
    drawStamp(g, text, place);
    g.restore();
  }, [image, looked, look, el, fill, w, h]);

  return (
    <span className="ly-pic">
      {image ? <canvas ref={ref} width={PX} height={PX} aria-hidden /> : <ImageIcon size={18} aria-hidden />}
    </span>
  );
}

function Words({ el, behind }: { el: TextElement; behind: string }) {
  useFontReady(el.font);
  // Words that sit on something else, such as white on a black strip, would vanish on the background alone.
  const tile = contrast(el.color, behind) < 2.5 ? (contrast(el.color, "#1d1b1f") > contrast(el.color, "#ffffff") ? "#1d1b1f" : "#ffffff") : behind;
  return (
    <span className="ly-pic" style={{ background: tile }} aria-hidden>
      <span className="ly-aa" style={{ fontFamily: fontFamilyStack(el.font), fontStyle: el.font.style, fontWeight: el.font.weight, color: el.color }}>
        Aa
      </span>
    </span>
  );
}

/** The part of the shape on this slide, from its own outline. */
function Shape({ el, behind, slide }: { el: ShapeElement; behind: string; slide: number }) {
  const { w, h } = el.box;
  const x = Math.min(Math.max(0, slide * SLIDE_W - el.box.x), Math.max(0, w - 1));
  const vw = Math.max(1, Math.min(w - x, SLIDE_W, (slide + 1) * SLIDE_W - el.box.x - x));
  const colour = (el.shape === "line" ? el.stroke?.color : el.fill) ?? "transparent";
  // Too close to the background, too see-through or too thin to make out: the icon says more.
  const faint =
    colour.toLowerCase() === behind.toLowerCase() || /,\s*0?\.[0-2]\d*\)$/.test(colour) || (el.shape === "path" && vw > h * 8);
  if (faint) return <span className="ly-pic"><Shapes size={18} aria-hidden /></span>;
  return (
    <span className="ly-pic" style={{ background: behind }}>
      <svg width="32" height="32" viewBox={`${x} 0 ${vw} ${h}`} aria-hidden>
        {el.shape === "rect" && <rect width={w} height={h} rx={el.cornerRadius} fill={colour} />}
        {el.shape === "ellipse" && <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={colour} />}
        {el.shape === "path" && <path d={el.svgPath} fill={colour} />}
        {el.shape === "line" && <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke={colour} strokeWidth={vw / 16} />}
      </svg>
    </span>
  );
}

/** How far apart two `#rrggbb` colours are in brightness, 1 to 21. Anything else counts as far apart. */
function contrast(a: string, b: string): number {
  const light = (hex: string) =>
    [1, 3, 5].reduce((sum, i, n) => sum + [0.2126, 0.7152, 0.0722][n] * (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2, 0);
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return 21;
  const [lo, hi] = [light(a), light(b)].sort((p, q) => p - q);
  return (hi + 0.05) / (lo + 0.05);
}
