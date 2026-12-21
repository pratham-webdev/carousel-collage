/**
 * A short tick on phones that support it (Android Chrome). Silent elsewhere, and
 * when the person asked for reduced motion.
 */
export function tick(ms = 8) {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate(ms);
  } catch {
    // Some browsers block vibration until the first tap; that's fine.
  }
}
