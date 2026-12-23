import { describe, expect, it } from "vitest";
import { isPhotoLook, lookId, lookOfId, LOOK_KIND, LOOK_LABELS, MENU_LOOKS, menuLook, PHOTO_LOOKS, photoIdOf } from "./looks";

describe("look ids", () => {
  it("gives each look's version of a photo its own id", () => {
    const ids = PHOTO_LOOKS.map((look) => lookId("abc", look));
    expect(new Set(ids).size).toBe(PHOTO_LOOKS.length);
    expect(ids.map(photoIdOf)).toEqual(PHOTO_LOOKS.map(() => "abc"));
    expect(ids.map(lookOfId)).toEqual([...PHOTO_LOOKS]);
    expect([photoIdOf("abc"), lookOfId("abc")]).toEqual(["abc", undefined]);
  });

  it("keeps every name a carousel may have saved, and ignores names it doesn't know", () => {
    expect(PHOTO_LOOKS.slice(0, 5)).toEqual(["film", "flash", "sunburn", "movie", "strip"]);
    expect([isPhotoLook("film"), isPhotoLook("reel"), isPhotoLook("sepia"), isPhotoLook(undefined)]).toEqual([true, true, false, false]);
  });
});

describe("the menu", () => {
  it("offers the four new looks, under the names people know", () => {
    expect(MENU_LOOKS.map((look) => LOOK_LABELS[look])).toEqual(["Reel", "Flash", "Sunburn", "Home movie"]);
  });

  it("finds the entry that matches an older look; Strip has none", () => {
    expect((["film", "flash", "sunburn", "movie", "strip", undefined] as const).map(menuLook))
      .toEqual(["reel", "flash2", "sunburn2", "movie2", undefined, undefined]);
    expect(MENU_LOOKS.map(menuLook)).toEqual([...MENU_LOOKS]);
    expect(MENU_LOOKS.map((look) => LOOK_KIND[look])).toEqual(["film", "flash", "sunburn", "movie"]);
  });
});
