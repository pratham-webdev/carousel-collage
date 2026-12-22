import { collectUnusedPhotos } from "./projects";

/**
 * Photos that no saved project uses can still be needed: by undo in an open
 * editor, or by an import that hasn't placed them yet, in this tab or another.
 * Those hold a shared Web Lock; clean-up needs the lock to itself.
 */
const NAME = "photos-in-use";
const RETRY_MS = 500;

const locks = () => globalThis.navigator?.locks as LockManager | undefined;

/** Keep every stored photo until `release`. Wait for `ready` before relying on it. */
export function holdPhotos(): { ready: Promise<void>; release: () => void } {
  const held = Promise.withResolvers<void>();
  const ready = Promise.withResolvers<void>();
  const manager = locks();
  if (manager) {
    manager
      .request(NAME, { mode: "shared" }, () => {
        ready.resolve();
        return held.promise;
      })
      .catch((err: unknown) => {
        console.warn("Photo lock failed", err);
        ready.resolve();
      });
  } else {
    ready.resolve(); // no locks, so cleanUpPhotos never deletes anything either
  }
  return { ready: ready.promise, release: held.resolve };
}

/**
 * Delete photos no project uses (PLAN.md §6.8), unless something holds them.
 * Tries twice, because an editor that has just closed may still be letting go.
 * Returns how many were deleted.
 */
export async function cleanUpPhotos(): Promise<number> {
  const manager = locks();
  if (!manager) return 0;
  const attempt = () =>
    manager.request(NAME, { ifAvailable: true }, (lock) => (lock ? collectUnusedPhotos() : null));
  const deleted = await attempt();
  if (deleted !== null) return deleted;
  await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  return (await attempt()) ?? 0;
}
