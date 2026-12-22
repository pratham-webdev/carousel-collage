import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { bundledTemplateIds } from "../templates";
import featured from "./featured/featured.json";
import { BUILT_IN } from "./featured";

it("home previews are up to date (if not, run scripts/shoot-featured.cjs)", () => {
  for (const f of featured) {
    const file = readFileSync(`templates/${f.id}.json`, "utf8");
    expect(createHash("sha256").update(file).digest("hex").slice(0, 12), f.id).toBe(f.from);
  }
  expect(BUILT_IN).toBe(bundledTemplateIds().length);
});
