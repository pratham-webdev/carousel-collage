import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import * as cache from "../photos/photoCache";

/**
 * Where photo pixels come from. The editor reads decoded previews from the
 * cache; export provides full-resolution images prepared for each slide.
 */
export type PhotoSource =
  | { kind: "cache" }
  | { kind: "static"; images: Map<string, CanvasImageSource & { width: number; height: number }> };

const Ctx = createContext<PhotoSource>({ kind: "cache" });
export const PhotoSourceProvider = Ctx.Provider;

export function usePhotoImage(blobId: string | undefined) {
  const source = useContext(Ctx);
  const cached = useSyncExternalStore(
    cache.subscribe,
    () => (source.kind === "cache" && blobId ? cache.getPreview(blobId) : null),
  );
  useEffect(() => {
    if (source.kind !== "cache" || !blobId) return;
    cache.retain(blobId);
    return () => cache.release(blobId);
  }, [source.kind, blobId]);

  if (!blobId) return null;
  if (source.kind === "static") return source.images.get(blobId) ?? null;
  return cached;
}
