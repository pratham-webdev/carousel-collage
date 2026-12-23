import { describe, expect, it } from "vitest";
import { isPhotoLook, lookId, lookOfId, PHOTO_LOOKS, photoIdOf } from "./looks";

describe("look ids", () => {
  it("gives each look's version of a photo its own id", () => {
    const ids = PHOTO_LOOKS.map((look) => lookId("abc", look));
    expect(new Set(ids).size).toBe(PHOTO_LOOKS.length);
    expect(ids.map(photoIdOf)).toEqual(PHOTO_LOOKS.map(() => "abc"));
    expect(ids.map(lookOfId)).toEqual([...PHOTO_LOOKS]);
    expect([photoIdOf("abc"), lookOfId("abc")]).toEqual(["abc", undefined]);
  });

  it("keeps Reel stored as film, and ignores names it doesn't know", () => {
    expect(PHOTO_LOOKS[0]).toBe("film");
    expect([isPhotoLook("film"), isPhotoLook("sepia"), isPhotoLook(undefined)]).toEqual([true, false, false]);
  });
});
