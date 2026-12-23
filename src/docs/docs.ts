/// <reference types="@pratham-webdev/docs-reader/client" />
import { icons, type ReaderDoc } from "@pratham-webdev/docs-reader";
import guide from "../../content/guide.md";
import story from "../../content/story.md";

/** The documents in the app's reader, by address: `#/docs/<slug>`. */
export const DOCS: ReaderDoc[] = [
  { slug: "guide", label: "Guide", title: "How to use it", icon: icons.book, doc: guide },
  { slug: "story", label: "Diary", title: "Development diary", icon: icons.page, doc: story },
];
