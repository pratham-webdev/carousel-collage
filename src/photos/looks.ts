/**
 * The looks a photo can have, named in one place (PLAN.md §5.7). Anything that
 * reads saved files checks against this list. The pixel work is in film.ts and
 * tableLook.ts; what is drawn over the frame is in canvas/overlays.ts.
 */

/**
 * Stored values. A carousel keeps only the name, so a name draws the same for
 * ever: a new version of a look gets a new name. "film" was the first Reel; it
 * still draws as it did, but the menu no longer offers it.
 */
export const PHOTO_LOOKS = ["film", "reel", "flash", "sunburn", "movie", "bold", "deep", "faded"] as const;
export type PhotoLook = (typeof PHOTO_LOOKS)[number];

/** The looks the menu offers, in its order: colour alone, then those that add light or damage. */
export const MENU_LOOKS = ["reel", "bold", "deep", "faded", "flash", "sunburn", "movie"] as const satisfies PhotoLook[];

export const LOOK_LABELS: Record<PhotoLook, string> = {
  film: "Reel", reel: "Reel", bold: "Bold", deep: "Deep", faded: "Faded", flash: "Flash", sunburn: "Sunburn", movie: "Home movie",
};

/** The menu's entry for a look. */
export const menuLook = (look: PhotoLook | undefined) => (look === "film" ? "reel" : look);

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
