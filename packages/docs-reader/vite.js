import { readFileSync } from "node:fs";
import { renderDoc } from "./render.js";

/**
 * Import `.md` files as finished documents. They are rendered while building,
 * so the page ships no parser. `?raw` and other queries are left to Vite.
 * @type {typeof import("./vite.js").docsReader}
 */
export function docsReader(options) {
  return {
    name: "docs-reader",
    enforce: "pre",
    load(id) {
      if (!id.endsWith(".md")) return null;
      this.addWatchFile(id);
      return { code: `export default ${JSON.stringify(renderDoc(readFileSync(id, "utf8"), options))};`, map: null, moduleType: "js" };
    },
  };
}
