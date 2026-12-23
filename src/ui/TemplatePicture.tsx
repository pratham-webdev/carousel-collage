/** The whole carousel in a sheet, with where the slides break. Children lie over its frames. */
import { useEffect, useRef, useState } from "react";
import { canvasSize } from "../model/geometry";
import type { Box, PhotoFill, Template } from "../model/types";
import type { PictureStyle } from "../canvas/PhotoSource";
import { canvasToBlob, releaseCanvas, type SlideImages } from "../render/renderSlide";
import { closeImages, drawPicture, pictureImages, type PhotoOf } from "../render/templatePicture";

/** As wide as the sheet, but never so short that its frames are too small to tap: then it scrolls. */
function sizeFor(doc: Template) {
  const { width, height } = canvasSize(doc);
  const ratio = width / height;
  const room = Math.min(window.innerWidth, 600) - 26;
  const h = Math.round(Math.min(window.innerHeight * 0.3, Math.max(140, room / ratio)));
  return { width: Math.round(h * ratio), height: h };
}

/** An object URL of the picture, drawn again when `style` changes. */
function usePicture(doc: Template, fills: Record<string, PhotoFill>, photoOf: PhotoOf, height: number, style: PictureStyle) {
  const [url, setUrl] = useState<string | null>(null);
  const images = useRef<Promise<SlideImages> | null>(null);
  useEffect(() => () => {
    void images.current?.then(closeImages);
    images.current = null;
  }, []);
  useEffect(() => {
    let alive = true;
    images.current ??= pictureImages(doc, fills, photoOf);
    void images.current.then(async (ready) => {
      if (!alive) return;
      const canvas = await drawPicture(doc, fills, ready, height * Math.min(2, window.devicePixelRatio || 1), style);
      try {
        const blob = await canvasToBlob(canvas, "image/webp", 0.85);
        if (alive) setUrl(URL.createObjectURL(blob));
      } finally {
        releaseCanvas(canvas);
      }
    }).catch((err) => console.warn("No picture", err));
    return () => {
      alive = false;
    };
  }, [doc, fills, photoOf, height, style]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

/** Where a box lies over the picture, in percent. */
export function over(doc: Template, box: Box): React.CSSProperties {
  const { width, height } = canvasSize(doc);
  return {
    left: `${((box.x + box.w / 2) / width) * 100}%`,
    top: `${((box.y + box.h / 2) / height) * 100}%`,
    width: `${(box.w / width) * 100}%`,
    height: `${(box.h / height) * 100}%`,
    transform: `translate(-50%, -50%) rotate(${box.rotation}deg)`,
  };
}

export const SlideLines = ({ slides }: { slides: number }) => (
  <>{Array.from({ length: slides - 1 }, (_, i) => <i key={i} className="tpl-line" style={{ left: `${((i + 1) / slides) * 100}%` }} />)}</>
);

export function TemplatePicture({ doc, fills, photoOf, style, children }: {
  doc: Template; fills: Record<string, PhotoFill>; photoOf: PhotoOf; style: PictureStyle; children?: React.ReactNode;
}) {
  const [size] = useState(() => sizeFor(doc));
  const url = usePicture(doc, fills, photoOf, size.height, style);
  return (
    <div className="tpl-scroll">
      <div className="tpl-pic" style={size}>
        {url && <img src={url} alt="" />}
        <SlideLines slides={doc.slideCount} />
        {children}
      </div>
    </div>
  );
}
