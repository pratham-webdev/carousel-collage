import type { ReactElement } from "react";
import type { ReaderOptions } from "./reader.js";

/**
 * `createReader` as a component. Keep `docs` in a constant outside your
 * component: a new list rebuilds the reader. `current` can change freely.
 */
export function DocsReader(props: ReaderOptions & { className?: string }): ReactElement;
