import { useEffect, useState } from "react";
import { trackHeadings } from "./outline.js";

/** @type {typeof import("./react.js").useActiveHeading} */
export function useActiveHeading(ref, headings) {
  const [active, setActive] = useState(-1);
  useEffect(() => (ref.current ? trackHeadings(ref.current, headings, setActive) : undefined), [ref, headings]);
  return active;
}
