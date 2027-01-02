/**
 * A template file goes to someone else's phone and comes from one: nothing
 * private goes out in it, and nothing in it is trusted on the way in.
 */
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Element, Template } from "../model/types";
import { bytes, chunk, jpeg, vp8, vp8x, webp } from "../photos/testImages";
import { archPath } from "../model/shapes";
import { loadBundledTemplates } from "../templates";
import { db } from "./db";
import { collectUnusedPhotos } from "./projects";
import { saveUserTemplate } from "./templates";
import { addTemplate, FILE_LIMIT, goesAlong, makeTemplateFile, readTemplateFile, TemplateFileError } from "./templateFile";

const box = { x: 10, y: 20, w: 300, h: 400, rotation: 2 };
const fit = { zoom: 2, offsetX: 0.1, offsetY: -0.1, rotation: 5 };
const font = { family: "Caveat", weight: 600, style: "normal" as const };
const picture = webp(vp8x(40, 30, 0x08), vp8(40, 30), chunk("EXIF", bytes("GPSLatitude 51.5 2024:03:09 18:20:05")));

const template = (): Template => ({
  schemaVersion: 1,
  id: "u-mine",
  name: "Saturday market",
  tags: ["mine", "3-slide"],
  slideCount: 3,
  aspect: "4:5",
  background: { type: "gradient", angle: 90, stops: [{ offset: 0, color: "#eee" }, { offset: 1, color: "rgba(1, 2, 3, 0.5)" }] },
  elements: [
    { kind: "photoFrame", id: "a", box, shape: "rounded", cornerRadius: 30, border: { width: 24, color: "#ffffff" }, look: "sunburn", stamp: true, leak: 2 },
    { kind: "photoFrame", id: "b", box, shape: "path", outline: "arch", svgPath: "M0 400V150A150 150 0 0 1 300 150V400Z", stamp: true },
    { kind: "text", id: "t", box, text: "back next week\nSaturdays", font, size: 64, color: "#111111", align: "center", letterSpacing: -2, lineHeight: 1.1 },
    { kind: "shape", id: "s", box, shape: "ellipse", fill: "transparent", stroke: { width: 8, color: "#000000" }, shadow: { blur: 28, offsetY: 12, color: "rgba(0,0,0,0.35)" } },
  ],
  kept: { a: { blobId: "secret-blob-id", ...fit, takenAt: 1709999999999 } },
});

/** Stands in for the worker: it "decodes" whatever header it is given. */
const process = vi.fn(async (b: Blob) => ({ width: 40, height: 30, preview: new Blob([await b.arrayBuffer()], { type: "image/webp" }), thumb: new Blob(["t"]) }));
const photoOf = async () => new Blob([picture], { type: "image/webp" });
const made = async (t = template()) => JSON.parse(await (await makeTemplateFile(t, photoOf)).file.text());
const read = (json: unknown) => readTemplateFile(new Blob([typeof json === "string" ? json : JSON.stringify(json)]), process);
const why = (json: unknown) => read(json).then(() => "read", (e) => (e instanceof TemplateFileError ? e.message : `crashed: ${e}`));

const DAMAGED = "This file is damaged.";
const NOT_ONE = "This isn't a template file.";
const NEWER = "Made by a newer version of the app.";
const TOO_BIG = "This file is too big.";

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

beforeEach(async () => {
  process.mockClear();
  await Promise.all([db.projects, db.photos, db.templates].map((t) => t.clear()));
});

describe("sending a template", () => {
  it("is a text file named after it, that says what it is first", async () => {
    const { file } = await makeTemplateFile(template(), photoOf);
    expect([file.name, file.type]).toEqual(["saturday-market-template.txt", "text/plain"]);
    expect((await file.text()).startsWith('{"format":"carousel-collage-template","version":1,')).toBe(true);
  });

  it("leaves out when and where the photo was taken, and every id of ours", async () => {
    const json = await made();
    const text = JSON.stringify(json);
    expect(text).not.toMatch(/takenAt|secret-blob-id|u-mine|1709999999999|createdAt/);
    const sent = Buffer.from(json.photos.p1.data, "base64").toString("latin1");
    expect(sent).not.toMatch(/EXIF|GPS|2024:03:09/);
    // A stamp would show the day it was opened instead, so it goes too; the empty frame keeps its own.
    expect(json.template.elements.map((e: { stamp?: boolean }) => !!e.stamp)).toEqual([false, true, false, false]);
  });

  it("says what goes along", () => {
    expect(goesAlong(template())).toEqual({ photos: 1, texts: 1, stamps: true });
    expect(goesAlong({ ...template(), kept: undefined })).toEqual({ photos: 0, texts: 1, stamps: false });
  });

  it("won't make a file the other phone would refuse", async () => {
    const huge = new Blob([webp(vp8(10, 10), chunk("ALPH", new Uint8Array(FILE_LIMIT)))]);
    await expect(makeTemplateFile(template(), async () => huge)).rejects.toThrow("too big");
    await expect(makeTemplateFile(template(), async () => undefined)).rejects.toThrow(DAMAGED);
  });
});

describe("opening a template file", () => {
  it("brings the same layout back, with new ids, and stores nothing until it is added", async () => {
    const { template: t, photos } = await read(await made());
    expect(await db.photos.count() + (await db.templates.count())).toBe(0);
    const [a] = t.elements;
    const blobId = t.kept![a.id].blobId;
    expect([...photos.keys()]).toEqual([blobId]);
    expect(blobId).not.toMatch(/^p1$|secret/);
    expect(t.id.startsWith("u-")).toBe(true);
    expect(new Set([...t.elements.map((e) => e.id), "a", "b", "t", "s", "u-mine"]).size).toBe(9);
    const bare = (els: Element[]) => els.map(({ id: _, ...e }) => e);
    const sent = template();
    delete (sent.elements[0] as { stamp?: boolean }).stamp;
    expect(bare(t.elements)).toEqual(bare(sent.elements));
    expect(t.background).toEqual(sent.background);
    expect([t.name, t.slideCount, t.aspect, t.tags]).toEqual(["Saturday market", 3, "4:5", ["mine", "3-slide"]]);
    expect(t.kept![a.id]).toEqual({ blobId, ...fit });
  });

  it("keeps a photo in the letters, and says so only then, so an older app can read the rest", async () => {
    const t = template();
    t.elements = t.elements.map((e) => (e.kind === "text" ? { ...e, look: "movie", leak: 2 } : e));
    t.kept = { t: { ...fit, blobId: "secret-blob-id" } };
    const json = await made(t);
    expect(json.version).toBe(2);
    const back = (await read(json)).template;
    const words = back.elements.find((e) => e.kind === "text")!;
    expect([words.look, words.leak, Object.keys(back.kept!)]).toEqual(["movie", 2, [words.id]]);
  });

  it("keeps opacity, and refuses one that isn't", async () => {
    const t = template();
    t.elements = t.elements.map((e) => ({ ...e, opacity: 0.4 }));
    expect((await read(await made(t))).template.elements.every((e) => e.opacity === 0.4)).toBe(true);
    const json = await made(t);
    json.template.elements[0].opacity = 2;
    expect(await why(json)).toBe(DAMAGED);
  });

  it("adds it with its photos, once, beside one of the same name, where clean-up leaves them", async () => {
    await saveUserTemplate(template());
    const got = await read(await made());
    await Promise.all([addTemplate(got), addTemplate(got)]);
    expect((await db.templates.toArray()).map((t) => t.name).sort()).toEqual(["Saturday market", "Saturday market 2"]);
    expect(await db.photos.count()).toBe(1);
    expect(await collectUnusedPhotos()).toBe(0);
  });

  it("takes every built-in layout as it is", async () => {
    for (const t of loadBundledTemplates()) {
      const back = (await read(await made(t))).template;
      const bare = (els: Element[]) => els.map(({ id: _, ...e }) => e);
      expect([t.id, bare(back.elements)]).toEqual([t.id, bare(t.elements)]);
    }
  });

  it("says when it isn't one, is newer, is too big or is damaged", async () => {
    const good = await made();
    const whole = JSON.stringify(good);
    for (const bad of ["", "hello", "PK\x03\x04", "[1,2]", "null", "{}", '{"format":"carousel-collage-backup"}', "[".repeat(100_000)]) expect(await why(bad)).toBe(NOT_ONE);
    expect(await why(whole.slice(0, whole.length / 2))).toBe(DAMAGED);
    expect(await why({ ...good, version: 3 })).toBe(NEWER);
    expect(await why({ ...good, version: "1" })).toBe(DAMAGED);
    expect(await why({ ...good, template: null })).toBe(DAMAGED);
    const tooBig = new Blob([new Uint8Array(FILE_LIMIT + 1)]);
    const text = vi.spyOn(tooBig, "text");
    await expect(readTemplateFile(tooBig, process)).rejects.toThrow(TOO_BIG);
    expect(text).not.toHaveBeenCalled();
  });

  it("refuses anything out of bounds in the layout", async () => {
    const good = await made();
    const layout = async (change: object) => why({ ...good, template: { ...good.template, ...change } });
    const element = async (i: number, change: object) => layout({ elements: good.template.elements.map((e: object, j: number) => (i === j ? { ...e, ...change } : e)) });
    const cases: [string, Promise<string>][] = [
      ["no slides", layout({ slideCount: 0 })],
      ["too many slides", layout({ slideCount: 21 })],
      ["half a slide", layout({ slideCount: 1.5 })],
      ["a shape of slide", layout({ aspect: "2:1" })],
      ["a picture behind", layout({ background: { type: "image", asset: { kind: "bundled", path: "https://x.test/a.png" }, fit: "cover" } })],
      ["a colour that is code", layout({ background: { type: "solid", color: "url(https://x.test)" } })],
      ["a named colour", layout({ background: { type: "solid", color: "red" } })],
      ["a gradient of one", layout({ background: { type: "gradient", angle: 0, stops: [{ offset: 0, color: "#000" }] } })],
      ["a stop off the end", layout({ background: { type: "gradient", angle: 0, stops: [{ offset: 0, color: "#000" }, { offset: 2, color: "#000" }] } })],
      ["not a list", layout({ elements: { length: 1 } })],
      ["a sticker", element(3, { kind: "sticker", asset: { kind: "bundled", path: "x" } })],
      ["a photo of our ids", element(3, { kind: "photo", blobId: "x", fit })],
      ["an unknown kind", element(3, { kind: "iframe" })],
      ["two of one id", element(1, { id: good.template.elements[0].id })],
      ["no box", element(0, { box: null })],
      ["a box of words", element(0, { box: { ...box, w: "300" } })],
      ["an endless box", element(0, { box: { ...box, w: 1e9 } })],
      ["a negative box", element(0, { box: { ...box, h: -1 } })],
      ["far away", element(0, { box: { ...box, x: -1e12 } })],
      ["an unknown frame", element(0, { shape: "star" })],
      ["a path that is code", element(1, { outline: undefined, svgPath: "M0 0<script>" })],
      ["a path of huge numbers", element(1, { outline: undefined, svgPath: "M0 0A1e999 1 0 0 1 5 5" })],
      ["a path of endless digits", element(1, { outline: undefined, svgPath: `M${"9".repeat(400)} 0` })],
      ["a path with none", element(1, { svgPath: undefined })],
      ["a huge radius", element(0, { cornerRadius: 1e9 })],
      ["a huge border", element(0, { border: { width: 51, color: "#000" } })],
      ["a huge blur", element(3, { shadow: { blur: 101, offsetY: 0, color: "#000" } })],
      ["a huge stroke", element(3, { stroke: { width: -1, color: "#000" } })],
      ["a huge word", element(2, { size: 1e6 })],
      ["a tiny word", element(2, { size: 0 })],
      ["no words", element(2, { text: 5 })],
      ["a font from elsewhere", element(2, { font: { ...font, family: "Comic Sans MS" } })],
      ["a font weight", element(2, { font: { ...font, weight: 5000 } })],
      ["a font style", element(2, { font: { ...font, style: "oblique" } })],
      ["a wide spacing", element(2, { letterSpacing: 4001 })],
      ["a tall line", element(2, { lineHeight: 1000 })],
      ["a side", element(2, { align: "justify" })],
      ["kept is a list", layout({ kept: [] })],
      ["kept for a plain shape", layout({ kept: { s: good.template.kept.a } })],
      ["kept for nobody", layout({ kept: { zz: good.template.kept.a } })],
      ["kept without its photo", layout({ kept: { a: { ...fit, blobId: "p9" } } })],
      ["a huge zoom", layout({ kept: { a: { ...fit, blobId: "p1", zoom: 1e9 } } })],
    ];
    for (const [name, got] of cases) expect([name, await got]).toEqual([name, DAMAGED]);
    expect(await element(0, { look: "newest" })).toBe(NEWER);
    expect(await element(3, { onclick: "x", __proto__x: 1, added: true })).toBe("read");
  });

  it("drops what it doesn't know, and keys that would reach the object itself", async () => {
    const good = await made();
    good.template.extra = "x";
    Object.assign(good.template.elements[0], { added: true, paint: "#000", blobId: "stolen", toString: "x" });
    const text = JSON.stringify(good).replace('"photos":{', '"photos":{"__proto__":{"data":"!!"},').replace('"name"', '"__proto__":{"polluted":1},"name"');
    const { template: t } = await read(text);
    expect(Object.keys(t).sort()).toEqual(["aspect", "background", "elements", "id", "kept", "name", "schemaVersion", "slideCount", "tags"]);
    expect(Object.keys(t.elements[0]).sort()).toEqual(["border", "box", "cornerRadius", "id", "kind", "leak", "look", "shape"]);
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
    // A key that names a part of every object is still just a key.
    const sneaky = await made();
    sneaky.template.kept = { a: { ...fit, blobId: "constructor" } };
    expect(await why(sneaky)).toBe(DAMAGED);
  });

  it("trims the name", async () => {
    const good = await made();
    const name = async (n: unknown) => (await read({ ...good, template: { ...good.template, name: n } })).template.name;
    expect(await name("  a\u0000\n\u202eb  ")).toBe("a b");
    expect(await name("x".repeat(200))).toHaveLength(80);
    // Never half an emoji at the end.
    expect(await name("x".repeat(79) + "🌊")).toBe("x".repeat(79));
    expect(await name("")).toBe("My template");
    expect(await name(7)).toBe("My template");
  });

  it("checks a picture's size before anything decodes it", async () => {
    const good = await made();
    const withPhoto = (data: unknown) => why({ ...good, photos: { p1: { data } } });
    expect(await withPhoto(b64(webp(vp8(16000, 16000))))).toBe(TOO_BIG);
    expect(await withPhoto(b64(webp(vp8x(10, 10), vp8(16000, 16000))))).toBe(DAMAGED);
    expect(await withPhoto(b64(jpeg(60000, 60000)))).toBe(TOO_BIG);
    for (const bad of ["", "not base64!", 7, null, b64(bytes("\x89PNG\r\n\x1a\n....")), b64(bytes('<svg onload="x()"/>'))]) expect(await withPhoto(bad)).toBe(DAMAGED);
    expect(process).not.toHaveBeenCalled();
    // Many big ones together are too much, even if each is allowed.
    const frames = Array.from({ length: 40 }, (_, i) => ({ kind: "photoFrame", id: `f${i}`, box, shape: "rect" }));
    const many = {
      ...good,
      template: { ...good.template, elements: frames, kept: Object.fromEntries(frames.map((f, i) => [f.id, { ...fit, blobId: `p${i}` }])) },
      photos: Object.fromEntries(frames.map((_, i) => [`p${i}`, { data: b64(webp(vp8(2048, 2048))) }])),
    };
    expect(await why(many)).toBe(TOO_BIG);
    expect(process).not.toHaveBeenCalled();
  });

  it("calls a picture that won't decode damaged, and adds nothing", async () => {
    process.mockRejectedValueOnce(new Error("bad image"));
    expect(await why(await made())).toBe(DAMAGED);
    expect(await db.photos.count()).toBe(0);
  });

  it("stores neither half when the phone is full", async () => {
    const got = await read(await made());
    const full = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    db.templates.hook("creating", full);
    await expect(addTemplate(got)).rejects.toThrow();
    db.templates.hook("creating").unsubscribe(full);
    expect(await db.photos.count() + (await db.templates.count())).toBe(0);
  });
});

/** Each one over a limit for the whole template, by a little. */
const HEAVY: [string, Element[]][] = [
  ["items", many(201, (id) => ({ kind: "shape", id, box, shape: "rect", fill: "#000" }))],
  ["text", many(5, (id) => ({ kind: "text", id, box, text: "a ".repeat(2001), font, size: 16, color: "#000", align: "left" }))],
  ["outlines", many(4, (id) => ({ kind: "shape", id, box, shape: "path", svgPath: `M0 0${"L1 1".repeat(3800)}`, fill: "#000" }))],
  ["shadows", many(51, (id) => ({ kind: "shape", id, box, shape: "rect", fill: "#000", shadow: { blur: 10, offsetY: 0, color: "#000" } }))],
  ["area", many(31, (id) => ({ kind: "shape", id, box: { ...box, w: 5000, h: 2000 }, shape: "rect", fill: "#000" }))],
];
function many(n: number, make: (id: string) => Element): Element[] {
  return Array.from({ length: n }, (_, i) => make(`e${i}`));
}

describe("limits for the whole template", () => {
  it.each(HEAVY)("is neither sent nor opened with too much: %s", async (what, elements) => {
    const heavy = { ...template(), elements, kept: undefined };
    await expect(makeTemplateFile(heavy, photoOf)).rejects.toMatchObject({ why: "big", what });
    const good = await made();
    await expect(read({ ...good, template: heavy })).rejects.toMatchObject({ why: "big", what });
  });

  it("counts a shadowed drawn outline ten times, and redraws an arch from its box", async () => {
    const good = await made();
    const drawn = { kind: "shape", id: "s", box, shape: "path", svgPath: `M0 0${"L1 1".repeat(700)}`, fill: "#000", shadow: { blur: 10, offsetY: 0, color: "#000" } };
    await expect(read({ ...good, template: { ...good.template, elements: [drawn], kept: {} } })).rejects.toMatchObject({ what: "outlines" });
    // What the file says an arch looks like is not taken.
    const arch = { kind: "shape", id: "s", box, shape: "path", outline: "arch", svgPath: `M0 0${"L1 1".repeat(9000)}`, fill: "#000" };
    const { template: t } = await read({ ...good, template: { ...good.template, elements: [arch], kept: {} } });
    expect(t.elements[0]).toMatchObject({ svgPath: archPath(box.w, box.h) });
  });

  it("is neither sent nor opened with too many film looks on kept photos", async () => {
    const elements = many(51, (id) => ({ kind: "photoFrame", id, box, shape: "rect", look: "reel" }));
    const fill = { blobId: "secret-blob-id", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
    const heavy = { ...template(), elements, kept: Object.fromEntries(elements.map((e) => [e.id, fill])) };
    await expect(makeTemplateFile(heavy, photoOf)).rejects.toMatchObject({ why: "big", what: "looks" });
    // Empty frames draw no look.
    await expect(makeTemplateFile({ ...heavy, kept: undefined }, photoOf)).resolves.toBeDefined();
  });

  it("is neither sent nor opened with much of everything at once", async () => {
    const elements = [
      ...many(4, (id) => ({ kind: "text", id: `t${id}`, box, text: "a ".repeat(2000), font, size: 16, color: "#000", align: "left" })),
      ...many(1, (id) => ({ kind: "shape", id: `p${id}`, box, shape: "path", svgPath: `M0 0${"L1 1".repeat(4800)}`, fill: "#000" })),
      ...many(20, (id) => ({ kind: "shape", id: `a${id}`, box: { ...box, w: 6000, h: 2000 }, shape: "rect", fill: "#000" })),
    ];
    // 0.8 of the text, of the outlines and of the area each: any two would do, three are too much.
    const heavy = { ...template(), elements, kept: undefined };
    await expect(makeTemplateFile(heavy, photoOf)).rejects.toMatchObject({ why: "big", what: "all" });
    await expect(makeTemplateFile({ ...heavy, elements: elements.slice(4) }, photoOf)).resolves.toBeDefined();
  });

  it("takes what the app's own controls reach", async () => {
    const t = template();
    Object.assign(t.elements[2], { size: 1200, letterSpacing: 3600, lineHeight: 5, text: "a".repeat(8000) });
    expect((await read(await made(t))).template.elements).toHaveLength(4);
  });

  it("won't send a photo the other phone would refuse", async () => {
    for (const bad of [webp(vp8(3000, 10)), bytes("not a picture")]) {
      const blob = new Blob([bad]);
      await expect(makeTemplateFile(template(), async () => blob)).rejects.toBeInstanceOf(TemplateFileError);
    }
  });
});

describe("a kept photo that is cropped", () => {
  const sent = async (change: object, frame: object = {}, size = [30, 40]) => {
    const t = template();
    t.elements = [{ kind: "photoFrame", id: "a", box, shape: "rect", ...frame } as Element];
    t.kept = { a: { blobId: "x", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0, ...change } };
    return (await makeTemplateFile(t, async () => new Blob([webp(vp8(size[0], size[1]))]))).cropped;
  };

  it("is said to be, since it goes whole", async () => {
    expect(await sent({})).toBe(false);
    expect(await sent({ zoom: 1.4 })).toBe(true);
    expect(await sent({ rotation: 8 })).toBe(true);
    expect(await sent({}, {}, [40, 30])).toBe(true);
    expect(await sent({}, { shape: "circle" })).toBe(true);
  });
});
