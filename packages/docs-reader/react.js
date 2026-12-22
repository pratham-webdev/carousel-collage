import { createElement, useEffect, useRef } from "react";
import { createReader } from "./reader.js";

/** @type {typeof import("./react.js").DocsReader} */
export function DocsReader({ className, ...options }) {
  /** @type {import("react").RefObject<HTMLDivElement | null>} */
  const root = useRef(null);
  /** @type {import("react").RefObject<import("./reader.js").Reader | null>} */
  const reader = useRef(null);
  const latest = useRef(options);
  const shown = useRef(options.current);
  useEffect(() => {
    latest.current = options;
  });

  // The reader keeps its own DOM, so it is made once per list of documents.
  useEffect(() => {
    if (!root.current) return;
    const { onNavigate, ...rest } = latest.current;
    shown.current = rest.current;
    reader.current = createReader(root.current, {
      ...rest,
      ...(onNavigate ? { onNavigate: (slug) => latest.current.onNavigate?.(slug) } : {}),
    });
    return () => reader.current?.destroy();
  }, [options.docs]);

  useEffect(() => {
    if (options.current === undefined || options.current === shown.current) return;
    shown.current = options.current;
    void reader.current?.show(options.current);
  }, [options.current]);

  return createElement("div", { ref: root, className });
}
