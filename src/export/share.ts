/**
 * Chrome shares at most this many files at once. It comes from a search excerpt
 * of Chromium's source (kMaxSharedFileCount), not checked on a phone: a share
 * the browser refuses anyway still ends with "Save instead".
 */
export const SHARE_LIMIT = 10;

/** The slides of each share, in order. */
export function shareBatches(slides: number[]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < slides.length; i += SHARE_LIMIT) out.push(slides.slice(i, i + SHARE_LIMIT));
  return out;
}

export function shareLabel(batches: number[][], batch: number): string {
  if (batches.length < 2) return "Share";
  const part = batches[batch];
  const [first, last] = [part[0] + 1, part[part.length - 1] + 1];
  return first === last ? `Share ${first}` : `Share ${first}–${last}`;
}

/** Slides tapped for before they were ready: share now if the browser still counts the tap, else ask for one more. */
export const whenReady = (tapFresh: boolean) => (tapFresh ? "share" : "shareNow");

export function shareFailure(err: unknown): "cancelled" | "shareNow" | "failed" {
  const name = (err as { name?: string }).name;
  return name === "AbortError" ? "cancelled" : name === "NotAllowedError" ? "shareNow" : "failed";
}

/** Whether this browser can hand pictures to other apps. */
export function canSharePictures(): boolean {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] });
}
