/**
 * The looks a photo can have, named in one place (PLAN.md §5.7). Anything that
 * reads saved files checks against this list. The pixel work is in film.ts and
 * grade.ts (older looks) and tableLook.ts; what is drawn over the frame is in
 * canvas/overlays.ts.
 */

/**
 * Stored values. A carousel keeps only the name, so a name draws the same for
 * ever: a new version of a look gets a new name. The first five are older
 * versions ("film" was Reel); they still draw but the menu no longer offers them.
 */
export const PHOTO_LOOKS = ["film", "flash", "sunburn", "movie", "strip", "reel", "flash2", "sunburn2", "movie2"] as const;
export type PhotoLook = (typeof PHOTO_LOOKS)[number];

/** The looks the menu offers, in its order. */
export const MENU_LOOKS = ["reel", "flash2", "sunburn2", "movie2"] as const satisfies PhotoLook[];

/** Versions of one look share a kind: what is drawn over the frame goes by it. */
export const LOOK_KIND = {
  film: "film", flash: "flash", sunburn: "sunburn", movie: "movie", strip: "strip",
  reel: "film", flash2: "flash", sunburn2: "sunburn", movie2: "movie",
} as const satisfies Record<PhotoLook, string>;

const KIND_LABELS = { film: "Reel", flash: "Flash", sunburn: "Sunburn", movie: "Home movie", strip: "Strip" };
export const LOOK_LABELS = Object.fromEntries(PHOTO_LOOKS.map((look) => [look, KIND_LABELS[LOOK_KIND[look]]])) as Record<PhotoLook, string>;

/** Whether a look is one of the current ones, not an older version. */
export const isMenuLook = (look: PhotoLook | undefined) => (MENU_LOOKS as readonly unknown[]).includes(look);

/** The menu's entry for a look: itself, or the current version of an older one. Strip has none. */
export const menuLook = (look: PhotoLook | undefined) => look && MENU_LOOKS.find((name) => LOOK_KIND[name] === LOOK_KIND[look]);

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
