import { newFill } from "../model/photoFit";
import type { PhotoFill, Template } from "../model/types";

/**
 * Photos shown in the previews of the bundled templates, so a layout made for
 * photos doesn't look like a set of grey boxes. New projects never get them.
 * Credits are in templates/samples/README.md and at the end of the guide.
 */
const FILES = import.meta.glob<string>("../../templates/samples/*.webp", { eager: true, import: "default", query: "?url&no-inline" });

/** For each template, a photo per frame in drawing order. */
const SAMPLES: Record<string, string> = {
  "that-was-3": "cat sand rocks roses burrata arch rome water dunes buns chair pier",
  "prints-on-a-view-3": "island chair juice rocks sky",
  "good-things-3": "pinkdune cherries buns water",
  "film-reel-3": "hammock arches cat rocks",
  "loose-prints-3": "hammock juice sand rocks flower cat burrata pier sky bike",
  "long-view-3": "dunes",
  "film-strips-2": "sky rome cat pier dunes arch roses bike",
  "this-or-that-2": "water dunes burrata pancakes",
  "film-frame-1": "paving",
  "photo-booth-1": "roses dog cat dog cat",
  "weekend-cover-1": "sky",
  "eight-and-a-word-1": "pancakes bike tulips cat cherries radio dog pizza",
  "back-from-the-lab-3": "pier cat rocks bike",
  "who-came-over-3": "dog chair cat flower radio",
  "day-trip-2": "island cherries",
  "instant-print-1": "dog",
};

/** Photos drawn closer in, to look like another shot of the same thing. */
const CLOSER: Record<string, Record<number, number>> = { "photo-booth-1": { 3: 1.5, 4: 1.5 } };

const urlOf = (name: string) => FILES[`../../templates/samples/${name}.webp`];

export const samplesFor = (id: string): string[] => SAMPLES[id]?.split(" ") ?? [];
export const sampleNames = (): string[] => Object.keys(FILES).map((path) => path.slice(path.lastIndexOf("/") + 1, -".webp".length));

/** A fill per photo frame, with sample names for photo ids. Empty for a template saved by the user. */
export function sampleFills(t: Template): Record<string, PhotoFill> {
  const frames = t.elements.filter((e) => e.kind === "photoFrame");
  const names = samplesFor(t.id);
  return Object.fromEntries(
    names.slice(0, frames.length).map((name, i) => [frames[i].id, { ...newFill(name), zoom: CLOSER[t.id]?.[i] ?? 1 }]),
  );
}

export async function loadSample(name: string): Promise<ImageBitmap> {
  const res = await fetch(urlOf(name));
  if (!res.ok) throw new Error(`Sample photo ${name}: ${res.status}`);
  return createImageBitmap(await res.blob());
}
