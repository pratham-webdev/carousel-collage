/// <reference types="@pratham-webdev/docs-kit/client" />
import guide from "../../content/guide.md";
import story from "../../content/story.md";

/** The documents in the app's reader, by address: `#/docs/<slug>`. */
export const DOCS = { guide, story } as const;
export type DocSlug = keyof typeof DOCS;

export function isDocSlug(slug: string | undefined): slug is DocSlug {
  return slug !== undefined && Object.hasOwn(DOCS, slug);
}
