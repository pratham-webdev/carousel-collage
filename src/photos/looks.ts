/**
 * The looks a photo can have, named in one place (PLAN.md §5.7). Anything that
 * reads saved files checks against this list. The pixel work is in film.ts
 * (Reel) and grade.ts (the rest); what is drawn over the frame is in
 * canvas/overlays.ts.
 */

/** Stored values. "film" is Reel, the first look, and keeps its name. */
export const PHOTO_LOOKS = ["film", "flash", "sunburn", "movie", "strip"] as const;
export type PhotoLook = (typeof PHOTO_LOOKS)[number];

export const LOOK_LABELS: Record<PhotoLook, string> = {
  film: "Reel",
  flash: "Flash",
  sunburn: "Sunburn",
  movie: "Home movie",
  strip: "Strip",
};

/** False for no look, and for a value this version doesn't know: the photo is drawn plain. */
export const isPhotoLook = (value: unknown): value is PhotoLook => (PHOTO_LOOKS as readonly unknown[]).includes(value);

/** Where a photo's version in a look is kept: next to the photo itself, under its own id. */
export const lookId = (blobId: string, look: PhotoLook) => `${look}:${blobId}`;
export const lookOfId = (id: string): PhotoLook | undefined => PHOTO_LOOKS.find((look) => id.startsWith(`${look}:`));
/** The photo an image id belongs to, in a look or not. */
export const photoIdOf = (id: string) => {
  const look = lookOfId(id);
  return look ? id.slice(look.length + 1) : id;
};
