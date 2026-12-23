import { beforeEach, describe, expect, it, vi } from "vitest";

const made: string[] = [];
let failing = false;
let size = 10;

vi.mock("../storage/db", () => ({ db: { photos: { get: async (id: string) => ({ preview: id }) } } }));
vi.mock("./imageWorker", () => ({
  imageWorker: () => ({
    look: async (preview: string, look: string) => {
      made.push(`${look}:${preview}`);
      if (failing) throw new Error("The worker failed");
      return bitmap();
    },
  }),
}));

type Fake = { width: number; height: number; closed: boolean; close: () => void };
const bitmap = (): Fake => ({ width: size, height: size, closed: false, close() { this.closed = true; } });

const settle = () => new Promise((r) => setTimeout(r, 20));

let cache: typeof import("./photoCache");
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("createImageBitmap", async () => bitmap());
  cache = await import("./photoCache");
  made.length = 0;
  failing = false;
  size = 10;
});

/** What a mounted node does: draw, then say it uses it. */
const show = (id: string) => {
  const image = cache.getPreview(id);
  cache.retain(id);
  return image;
};

describe("a preview's lifetime", () => {
  it("isn't closed between being handed out and being claimed", async () => {
    size = 9000; // over the budget on its own
    cache.put("a", bitmap() as unknown as ImageBitmap);
    const a = cache.getPreview("a") as unknown as Fake;
    expect(a, "still there").toBeTruthy();
    cache.retain("a");
    await settle();
    expect(a.closed).toBe(false);
  });

  it("survives another being let go in the same step", async () => {
    size = 6000;
    cache.put("old", bitmap() as unknown as ImageBitmap);
    cache.retain("old");
    cache.put("next", bitmap() as unknown as ImageBitmap);
    cache.retain("next");
    await settle();
    cache.release("next");
    const next = cache.getPreview("next") as unknown as Fake;
    cache.release("old"); // evicts
    cache.retain("next");
    await settle();
    expect(next.closed).toBe(false);
  });

  it("is closed once nothing uses it and the budget is spent", async () => {
    size = 9000;
    const a = bitmap();
    cache.put("a", a as unknown as ImageBitmap);
    await settle();
    expect(a.closed).toBe(true);
  });
});

describe("looks waiting to be made", () => {
  it("are made in order of how close to the screen they are", async () => {
    cache.setRank((id) => Number(id.slice(-1)));
    for (const n of [3, 1, 2]) show(`flash:p${n}`);
    await settle();
    expect(made).toEqual(["flash:p1", "flash:p2", "flash:p3"]);
  });

  it("are dropped when another look is chosen first", async () => {
    for (const look of ["flash", "sunburn", "movie"]) {
      show(`${look}:p`);
      if (look !== "movie") cache.release(`${look}:p`);
    }
    await settle();
    expect(made).toEqual(["movie:p"]);
  });

  it("are made when something awaits them, shown or not", async () => {
    await expect(cache.loadPreview("strip:p")).resolves.toBeTruthy();
  });

  it("can be tried again after failing", async () => {
    failing = true;
    show("flash:p");
    await settle();
    expect(cache.hasFailed("flash:p")).toBe(true);
    cache.getPreview("flash:p");
    await settle();
    expect(made).toHaveLength(1); // not on its own

    failing = false;
    cache.retryPreview("flash:p");
    cache.getPreview("flash:p");
    await settle();
    expect(cache.hasFailed("flash:p")).toBe(false);
    expect(cache.getPreview("flash:p")).toBeTruthy();
  });
});
