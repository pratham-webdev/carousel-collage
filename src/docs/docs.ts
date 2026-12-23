/// <reference types="@pratham-webdev/docs-reader/client" />
import { icons, type ReaderDoc } from "@pratham-webdev/docs-reader";
import guide from "../../content/guide.md";
import story from "../../content/story.md";
import timeline from "../../content/timeline.md";
import changelog from "../../content/changelog.md";

const DIARY = { slug: "story", href: "#/docs/story", label: "Back to the diary" };

/** The documents in the app's reader, by address: `#/docs/<slug>`. */
export const DOCS: ReaderDoc[] = [
  { slug: "guide", label: "Guide", title: "How to use it", icon: icons.book, doc: guide },
  { slug: "story", label: "Diary", title: "Development diary", icon: icons.page, doc: story },
  { slug: "timeline", label: "Timeline", title: "The timeline", under: DIARY, doc: timeline },
  { slug: "changelog", label: "Changelog", under: DIARY, doc: changelog },
];
