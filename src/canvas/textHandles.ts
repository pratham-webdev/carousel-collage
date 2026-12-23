/** A box shorter than this on screen stacks its corner handles against the side ones. */
const SHORT_PX = 64;
const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];

/**
 * The corner handles a text box keeps: all, or none on a short box, where they
 * crowd the letters. The side handles stay, so it can always be resized.
 * `scale` is screen px per rpx.
 */
export const cornerHandles = (boxH: number, scale: number): string[] => (boxH * scale < SHORT_PX ? [] : CORNERS);
