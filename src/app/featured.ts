import { slideHeight, SLIDE_W } from "../model/geometry";
import type { Aspect } from "../model/types";
import list from "./featured/featured.json";
import filmReel from "./featured/film-reel-3.webp";
import prints from "./featured/prints-on-a-view-3.webp";
import thatWas from "./featured/that-was-3.webp";

const PICTURES: Record<string, string> = { "that-was-3": thatWas, "film-reel-3": filmReel, "prints-on-a-view-3": prints };

/** How many templates ship with the app. Listed here so the home page doesn't load them. */
export const BUILT_IN = 12;

/** Templates shown on the home page, as ready-made pictures: drawing them would need the whole canvas code. */
export const FEATURED = list.map((t) => ({
  id: t.id,
  name: t.name,
  slides: t.slides,
  picture: PICTURES[t.id],
  /** Width over height of the whole carousel. */
  ratio: (t.slides * SLIDE_W) / slideHeight(t.aspect as Aspect),
}));
