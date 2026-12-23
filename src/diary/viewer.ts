/**
 * What the diary does in the browser: a big point opens full screen on the slide
 * with its headline, swipes or steps through the rest, and a tap zooms a sketch.
 * The markup comes from timeline.ts. The listeners sit on one element, so they
 * keep working when the reader swaps documents.
 */

export const slideAt = (left: number, width: number, count: number) =>
  width ? Math.min(count - 1, Math.max(0, Math.round(left / width))) : 0;

/** The scroll position that puts the point this far along the content in the middle of the box. */
export const centred = (fraction: number, size: number, box: number) =>
  Math.min(Math.max(0, size - box), Math.max(0, fraction * size - box / 2));

/** Show where the track is: the slide in reach, the count, the dots, and which arrows are live. */
function mark(dialog: HTMLDialogElement, index: number) {
  const slides = dialog.querySelectorAll<HTMLElement>(".diary-slide");
  const count = slides.length;
  // Only the slide in view can be tabbed to or read out.
  if ([...slides].some((s, i) => i !== index && s.contains(document.activeElement))) {
    dialog.querySelector<HTMLElement>(".diary-track")!.focus({ preventScroll: true });
  }
  slides.forEach((s, i) => (s.inert = i !== index));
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

function toggleZoom(button: HTMLButtonElement, e: MouseEvent) {
  const img = button.querySelector("img")!;
  if (img.hidden) return;
  // Where on the picture the tap fell. A key press has no point: take the middle.
  const from = img.getBoundingClientRect();
  const x = e.detail ? (e.clientX - from.left) / from.width : 0.5;
  const y = e.detail ? (e.clientY - from.top) / from.height : 0.5;
  const zoomed = button.getAttribute("aria-pressed") !== "true";
  button.setAttribute("aria-pressed", String(zoomed));
  if (!zoomed) return;
  button.scrollLeft = centred(x, button.scrollWidth, button.clientWidth);
  button.scrollTop = centred(y, button.scrollHeight, button.clientHeight);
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
    const zoom = target.closest<HTMLButtonElement>(".diary-zoom");
    if (zoom) toggleZoom(zoom, e as MouseEvent);
  };

  // A picture that can't be fetched says so instead of showing as broken.
  const missing = (e: Event) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || img.hidden || !img.closest(".doc")?.querySelector(".diary")) return;
    img.hidden = true;
    const words = document.createElement("span");
    words.className = "diary-missing";
    words.textContent = "Needs a connection the first time";
    img.after(words);
  };
  const retry = () =>
    root.querySelectorAll(".diary-missing").forEach((words) => {
      const img = words.previousElementSibling as HTMLImageElement;
      words.remove();
      img.hidden = false;
      img.src = img.getAttribute("src")!;
    });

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
  // Loading errors don't bubble either.
  root.addEventListener("error", missing, true);
  addEventListener("online", retry);
  root.addEventListener("scroll", scroll, true);
  return () => {
    root.removeEventListener("click", click);
    root.removeEventListener("error", missing, true);
    removeEventListener("online", retry);
    root.removeEventListener("scroll", scroll, true);
  };
}
