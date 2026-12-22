import { normalizeAngle } from "../model/geometry";
import type { Box } from "../model/types";
import { tick } from "../ui/haptics";

/** Fingers turn a little on every pinch: nothing rotates until they have turned this far. */
export const HOLD_DEG = 6;
/** Closer than this to level, or to a quarter turn, it catches there... */
export const CATCH_DEG = 3;
/** ...and lets go again a little further out, so it doesn't flicker at the edge. */
export const LEAVE_DEG = 4;

/**
 * Follows the angle between two fingers, in degrees, and says what the rotation
 * should be. Used by the photo pinch and the item pinch, so both feel the same.
 */
export function startTurn(rotation: number, fingers: number) {
  let last = fingers;
  let turned = 0;
  /** Part of the turn spent on getting going, so it starts with a small step instead of a jump. */
  let spent: number | null = null;
  let caught = false;
  return (now: number): { rotation: number; turning: boolean; caught: boolean } => {
    turned += normalizeAngle(now - last);
    last = now;
    if (spent === null) {
      if (Math.abs(turned) < HOLD_DEG) return { rotation, turning: false, caught: false };
      spent = Math.sign(turned) * (HOLD_DEG - LEAVE_DEG);
    }
    const free = normalizeAngle(rotation + turned - spent);
    const quarter = Math.round(free / 90) * 90;
    const off = Math.abs(free - quarter);
    caught = off <= CATCH_DEG || (caught && off <= LEAVE_DEG);
    return { rotation: caught ? normalizeAngle(quarter) : free, turning: true, caught };
  };
}

/** What the grid shows while something turns: where, and the angle against `box`. */
export type Turn = { box: Box; angle: number; caught: boolean };

let current: Turn | null = null;
const listeners = new Set<() => void>();

/** Show the grid, or take it away with null. Buzzes when the angle catches. */
export function showTurn(turn: Turn | null) {
  if (turn === current) return;
  if (turn?.caught && !current?.caught) tick();
  current = turn;
  for (const l of listeners) l();
}
export const currentTurn = () => current;
export function onTurnChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
