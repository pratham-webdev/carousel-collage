import { createContext, useContext, useLayoutEffect, useSyncExternalStore } from "react";
import { SLIDE_W } from "../model/geometry";
import { photoIdOf } from "../photos/looks";
import { useEditorStore } from "../store/editorStore";
import * as cache from "../photos/photoCache";

// Photos on the slide in view are made first, then the ones nearest to it.
cache.setRank((id) => {
  const { doc, fills, viewSlide } = useEditorStore.getState();
  const blobId = photoIdOf(id);
  let nearest = Infinity;
  for (const el of doc.elements) {
    if (el.kind !== "photo" && el.kind !== "photoFrame") continue;
    if ((el.kind === "photo" ? el.blobId : fills[el.id]?.blobId) !== blobId) continue;
    nearest = Math.min(nearest, Math.abs(Math.floor((el.box.x + el.box.w / 2) / SLIDE_W) - viewSlide));
  }
  return nearest;
});

/**
 * Where photo pixels come from. The editor reads decoded previews from the
 * cache; export provides full-resolution images prepared for each slide.
 */
export type PhotoSource =
  | { kind: "cache" }
  | ({ kind: "static"; images: Map<string, CanvasImageSource & { width: number; height: number }> } & PictureStyle);

/** How a picture of a template differs from the slides themselves (never in an export). */
export type PictureStyle = {
  /** Elements whose photo is drawn faint: it stays behind when the template is saved. */
  faint?: ReadonlySet<string>;
  /** Draw empty frames grey, with a picture mark. */
  grey?: boolean;
  /** Frames to leave without the mark (model/shapes.ts). */
  unmarked?: ReadonlySet<string>;
};

const Ctx = createContext<PhotoSource>({ kind: "cache" });
export const PhotoSourceProvider = Ctx.Provider;

export function usePictureStyle(): PictureStyle {
  const source = useContext(Ctx);
  return source.kind === "static" ? source : {};
}

export function usePhotoImage(blobId: string | undefined) {
  const source = useContext(Ctx);
  const cached = useSyncExternalStore(
    cache.subscribe,
    () => (source.kind === "cache" && blobId ? cache.getPreview(blobId) : null),
  );
  // In the same step as the drawing, so it can't be freed in between.
  useLayoutEffect(() => {
    if (source.kind !== "cache" || !blobId) return;
    cache.retain(blobId);
    return () => cache.release(blobId);
  }, [source.kind, blobId]);

  if (!blobId) return null;
  if (source.kind === "static") return source.images.get(blobId) ?? null;
  return cached;
}
