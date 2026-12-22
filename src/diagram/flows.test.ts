import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FLOWS, PARTS, type PartId } from "./flows";

describe("how it works diagram", () => {
  it("names only files that exist", () => {
    const missing = Object.values(PARTS).flatMap((p) => p.files).filter((f) => !existsSync(f));
    expect(missing).toEqual([]);
  });

  it.each(FLOWS)("$id: arrows join neighbouring parts, one part per cell", ({ cells, arrows }) => {
    const taken = Object.values(cells).map((c) => c.join());
    expect(new Set(taken).size).toBe(taken.length);
    for (const { from, to } of arrows) {
      const a = cells[from];
      const b = cells[to];
      if (!a || !b) throw new Error(`${from} → ${to} has a missing end`);
      // Arrows only ever cross one gap, so they never run behind another part.
      expect(Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1).toBe(true);
    }
  });

  it("uses every part", () => {
    const used = new Set(FLOWS.flatMap((f) => Object.keys(f.cells)));
    expect((Object.keys(PARTS) as PartId[]).filter((id) => !used.has(id))).toEqual([]);
  });
});
