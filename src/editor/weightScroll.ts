/** The faded strip at the right of the weight row (styles.css). */
const FADE_PX = 24;
/** The row's own padding, left of the first button. */
const PAD_PX = 4;

/**
 * How far the weight row is scrolled when it opens: not at all if the chosen
 * weight is in view from the beginning, and otherwise to the start of a whole
 * button, as early as shows the chosen one.
 */
export function weightScroll(buttons: { left: number; width: number }[], chosen: number, view: number): number {
  const end = buttons[chosen].left + buttons[chosen].width;
  const room = view - FADE_PX;
  if (end <= room) return 0;
  const first = buttons.findIndex((b, i) => i === chosen || end - (b.left - PAD_PX) <= room);
  return buttons[first].left - PAD_PX;
}
