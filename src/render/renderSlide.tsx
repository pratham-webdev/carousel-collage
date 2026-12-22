import { ensureFonts, fontsIn } from "../fonts/loadFonts";
import { useEffect } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Layer, Stage } from "react-konva";
import Konva from "konva";
import { SLIDE_W, boxBounds, slideHeight } from "../model/geometry";
import type { PhotoFill, Template } from "../model/types";
import { PhotoSourceProvider, type PhotoSource } from "../canvas/PhotoSource";
import { SceneBackground, SceneElements } from "../canvas/SceneContent";

export type SlideImages = Extract<PhotoSource, { kind: "static" }>["images"];

export type RenderSlideOptions = {
  doc: Template;
  fills: Record<string, PhotoFill>;
  /** Decoded images for every photo on this slide, by photo id. */
  images: SlideImages;
  slide: number;
  /** Output width of one slide in pixels (e.g. 1080 or 2160). */
  slideWidthPx: number;
};

/**
 * Render one slide to a canvas, using the same scene components as the editor
 * (PLAN.md §6.6). A stage the size of one slide shows the scene shifted left by
 * slide × width, so neighbouring slides line up exactly at the seam (§6.5).
 */
export async function renderSlide(opts: RenderSlideOptions): Promise<HTMLCanvasElement> {
  const { slide, slideWidthPx, ...rest } = opts;
  return renderRegion({ ...rest, x0: slide * SLIDE_W, widthRpx: SLIDE_W, pxPerRpx: slideWidthPx / SLIDE_W });
}

export type RenderRegionOptions = {
  doc: Template;
  fills: Record<string, PhotoFill>;
  images: SlideImages;
  /** Left edge of the region, rpx. */
  x0: number;
  /** Region width, rpx. */
  widthRpx: number;
  pxPerRpx: number;
};

/** Render any full-height horizontal region of the canvas. Slides are regions. */
export async function renderRegion(opts: RenderRegionOptions): Promise<HTMLCanvasElement> {
  const { doc, fills, images, x0, widthRpx, pxPerRpx } = opts;
  const scale = pxPerRpx;
  const width = Math.round(widthRpx * scale);
  const height = Math.round(slideHeight(doc.aspect) * scale);

  // Load every font the slide uses first; missing ones draw in a fallback face.
  await ensureFonts(fontsIn(doc));
  if (document.fonts?.ready) await document.fonts.ready;

  const container = document.createElement("div");
  // React reports a crash in here instead of throwing it, so pass it on or this never ends.
  let fail: (err: unknown) => void = () => {};
  const root = createRoot(container, { onUncaughtError: (err) => fail(err) });
  const previousRatio = Konva.pixelRatio;
  // Layer canvases are sized by the global pixel ratio when created: use 1:1 for export.
  Konva.pixelRatio = 1;
  try {
    let stage: Konva.Stage | null = null;
    await new Promise<void>((resolve, reject) => {
      fail = reject;
      flushSync(() => {
        root.render(
          <Stage
            ref={(s) => {
              stage = s;
            }}
            width={width}
            height={height}
            scaleX={scale}
            scaleY={scale}
            x={-x0 * scale}
            listening={false}
          >
            <Layer listening={false}>
              <PhotoSourceProvider value={{ kind: "static", images }}>
                <SceneBackground doc={doc} />
                <SceneElements doc={doc} fills={fills} />
              </PhotoSourceProvider>
            </Layer>
            <Ready onReady={resolve} />
          </Stage>,
        );
      });
    });
    if (!stage) throw new Error("Render failed: no stage");
    return (stage as Konva.Stage).toCanvas({ pixelRatio: 1 });
  } finally {
    root.unmount();
    Konva.pixelRatio = previousRatio;
  }
}

function Ready({ onReady }: { onReady: () => void }) {
  useEffect(() => onReady(), [onReady]);
  return null;
}

/** Photo ids drawn on a given slide (only those need decoding for it). */
export function photoIdsOnSlide(doc: Template, fills: Record<string, PhotoFill>, slide: number): string[] {
  const x0 = slide * SLIDE_W;
  const x1 = x0 + SLIDE_W;
  const ids = new Set<string>();
  for (const el of doc.elements) {
    const b = boxBounds(el.box);
    if (b.maxX <= x0 || b.minX >= x1) continue;
    if (el.kind === "photoFrame" && fills[el.id]) ids.add(fills[el.id].blobId);
    if (el.kind === "photo") ids.add(el.blobId);
  }
  return [...ids];
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Encoding failed"))), type, quality),
  );
}

/** Free a canvas's pixel memory right away instead of waiting for GC. */
export function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}
