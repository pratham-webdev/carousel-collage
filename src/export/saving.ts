import { useSyncExternalStore } from "react";

/**
 * The one save that is running. It lives outside the export preview, so closing
 * the preview lets the downloads finish (they were asked for) and reopening it
 * can't start them again.
 */
export type Saving = { done: number; total: number };

let now: Saving | null = null;
const listeners = new Set<() => void>();

function set(next: Saving | null) {
  now = next;
  listeners.forEach((l) => l());
}

export const savingNow = () => now;

export const useSaving = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, savingNow);

/**
 * Run a save unless one is running. It holds for at least a second: file names go
 * by the second, and Chrome on Android stops to ask about a repeated one.
 */
export async function saveOnce(total: number, run: (report: (done: number) => void) => Promise<void>): Promise<"saved" | "failed" | "busy"> {
  if (now) return "busy";
  set({ done: 0, total });
  const held = new Promise((r) => setTimeout(r, 1000));
  try {
    await run((done) => set({ done, total }));
    return "saved";
  } catch (err) {
    console.error("Saving failed", err);
    return "failed";
  } finally {
    await held;
    set(null);
  }
}
