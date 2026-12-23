/**
 * What the diary does in the browser: a big point opens full screen on the slide
 * with its headline, swipes or steps through the rest, and a tap zooms a sketch.
 * The markup comes from timeline.ts. The listeners sit on one element, so they
 * keep working when the reader swaps documents.
 */

export const slideAt = (left: number, width: number, count: number) =>
  width ? Math.min(count - 1, Math.max(0, Math.round(left / width))) : 0;

/** Show where the track is: the count, the dots, and which arrows are live. */
function mark(dialog: HTMLDialogElement, index: number) {
  const count = dialog.querySelectorAll(".diary-slide").length;
  dialog.querySelector(".diary-count")!.textContent = `${index + 1}/${count}`;
  dialog.querySelectorAll(".diary-dots i").forEach((dot, i) => dot.classList.toggle("on", i === index));
  const [previous, next] = dialog.querySelectorAll<HTMLButtonElement>("[data-step]");
  const focused = document.activeElement;
  previous.disabled = index === 0;
  next.disabled = index === count - 1;
  // A button that goes dim under the focus hands it to the other one.
  if (focused === previous && previous.disabled) next.focus();
  if (focused === next && next.disabled) previous.focus();
}

const unzoom = (dialog: Element) =>
  dialog.querySelectorAll('.diary-zoom[aria-pressed="true"]').forEach((b) => b.setAttribute("aria-pressed", "false"));

const at = (track: Element) =>
  slideAt(track.scrollLeft, track.clientWidth, track.querySelectorAll(".diary-slide").length);

function open(dialog: HTMLDialogElement, index: number) {
  unzoom(dialog);
  dialog.showModal();
  const track = dialog.querySelector(".diary-track")!;
  track.querySelectorAll(".diary-slide").forEach((s) => (s.scrollTop = 0));
  track.scrollTo({ left: index * track.clientWidth, behavior: "instant" });
  mark(dialog, index);
}

export function watchDiary(root: Document) {
  const click = (e: Event) => {
    const target = e.target as Element;
    const opener = target.closest(".diary-open");
    if (opener) {
      const slide = target.closest<HTMLElement>("[data-slide]") ?? (opener as HTMLElement);
      open(opener.parentElement!.querySelector("dialog")!, Number(slide.dataset.slide));
      return;
    }
    const step = target.closest<HTMLElement>(".diary-viewer [data-step]");
    if (step) {
      const track = step.closest("dialog")!.querySelector(".diary-track")!;
      track.scrollTo({ left: (at(track) + Number(step.dataset.step)) * track.clientWidth });
      return;
    }
    const zoom = target.closest(".diary-zoom");
    zoom?.setAttribute("aria-pressed", String(zoom.getAttribute("aria-pressed") !== "true"));
  };

  // Scrolling doesn't bubble, so it is caught on the way down.
  const scroll = (e: Event) => {
    const track = e.target;
    if (!(track instanceof Element) || !track.classList.contains("diary-track")) return;
    const dialog = track.closest("dialog")!;
    if (!dialog.open) return;
    const index = at(track);
    const shown = dialog.querySelector(".diary-count")!.textContent!;
    if (shown.startsWith(`${index + 1}/`)) return;
    unzoom(dialog);
    mark(dialog, index);
    dialog.querySelector(".diary-status")!.textContent = `Slide ${index + 1} of ${shown.split("/")[1]}`;
  };

  root.addEventListener("click", click);
  root.addEventListener("scroll", scroll, true);
  return () => {
    root.removeEventListener("click", click);
    root.removeEventListener("scroll", scroll, true);
  };
}
