import type { Doc, RenderOptions } from "./render.js";

/** Fetch and render a Markdown file when it is opened. For apps without a build step; it loads marked. */
export function fromUrl(url: string, options?: RenderOptions): () => Promise<Doc>;
