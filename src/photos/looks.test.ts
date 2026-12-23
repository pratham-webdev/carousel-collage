import { describe, expect, it } from "vitest";
import { isPhotoLook, lookId, lookOfId, LOOK_LABELS, MENU_LOOKS, menuLook, PHOTO_LOOKS, photoIdOf } from "./looks";

describe("look ids", () => {
  it("gives each look's version of a photo its own id", () => {
    const ids = PHOTO_LOOKS.map((look) => lookId("abc", look));
    expect(new Set(ids).size).toBe(PHOTO_LOOKS.length);
    expect(ids.map(photoIdOf)).toEqual(PHOTO_LOOKS.map(() => "abc"));
    expect(ids.map(lookOfId)).toEqual([...PHOTO_LOOKS]);
    expect([photoIdOf("abc"), lookOfId("abc")]).toEqual(["abc", undefined]);
  });

  it("knows the stored names, in the order they came, and ignores any other", () => {
    expect(PHOTO_LOOKS).toEqual(["film", "reel", "flash", "sunburn", "movie", "bold", "deep", "faded"]);
    expect([isPhotoLook("film"), isPhotoLook("reel"), isPhotoLook("strip"), isPhotoLook(undefined)]).toEqual([true, true, false, false]);
    expect(lookOfId("strip:abc")).toBeUndefined();
  });
});

describe("the menu", () => {
  it("offers seven looks, under the names people know", () => {
    expect(MENU_LOOKS.map((look) => LOOK_LABELS[look])).toEqual(["Reel", "Bold", "Deep", "Faded", "Flash", "Sunburn", "Home movie"]);
  });

  it("shows film, the first Reel, as Reel", () => {
    expect([LOOK_LABELS.film, menuLook("film"), menuLook(undefined)]).toEqual(["Reel", "reel", undefined]);
    expect(MENU_LOOKS.map(menuLook)).toEqual([...MENU_LOOKS]);
  });
});
