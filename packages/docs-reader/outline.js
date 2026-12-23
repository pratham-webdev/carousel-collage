/** Which section is being read. Plain DOM; react.js wraps it in a hook. */

/** @type {typeof import("./outline.js").activeHeading} */
export function activeHeading(tops, line) {
  if (tops.length === 0) return -1;
  let active = 0;
  tops.forEach((top, i) => {
    if (top <= line) active = i;
  });
  return active;
}

/** As `activeHeading`, but none while the first heading is still below the line. @type {typeof import("./outline.js").sectionAt} */
export function sectionAt(tops, line, atEnd) {
  if (atEnd) return tops.length - 1;
  return tops.length === 0 || tops[0] > line ? -1 : activeHeading(tops, line);
}

/** @type {typeof import("./outline.js").trackHeadings} */
export function trackHeadings(root, headings, onChange, line = 0.3) {
  let frame = 0;
  let last = -2;
  const update = () => {
    frame = 0;
    const top = root.getBoundingClientRect().top;
    const tops = headings.map(({ id }) => {
      const el = root.ownerDocument.getElementById(id);
      return el ? el.getBoundingClientRect().top - top : Infinity;
    });
    // A short last section never reaches the line: the end of the page counts as being in it.
    const atEnd = root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 4;
    const now = sectionAt(tops, root.clientHeight * line, atEnd);
    if (now === last) return;
    last = now;
    onChange(now);
  };
  const schedule = () => {
    frame ||= requestAnimationFrame(update);
  };
  update();
  root.addEventListener("scroll", schedule, { passive: true });
  const resize = new ResizeObserver(schedule);
  resize.observe(root);
  return () => {
    root.removeEventListener("scroll", schedule);
    resize.disconnect();
    cancelAnimationFrame(frame);
  };
}

/** @type {typeof import("./outline.js").scrollToHeading} */
export function scrollToHeading(id) {
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
}
