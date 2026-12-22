import type { RefObject } from "react";
import type { Heading } from "./render.js";

/** Index of the section being read inside the scrolling element `ref`. -1 when there is none. */
export function useActiveHeading(ref: RefObject<HTMLElement | null>, headings: Heading[]): number;
