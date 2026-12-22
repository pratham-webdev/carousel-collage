import { renderDoc } from "./render.js";

/** @type {typeof import("./load.js").fromUrl} */
export function fromUrl(url, options) {
  return async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    // A single-page host may answer a missing file with its home page.
    if (response.headers.get("content-type")?.includes("text/html")) throw new Error(`${url} is a web page, not Markdown`);
    return renderDoc(await response.text(), options);
  };
}
