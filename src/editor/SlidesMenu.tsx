import { useLayoutEffect, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import { allSlides } from "../export/exportSlides";
import { MAX_SLIDES, MIN_SLIDES, SLIDE_W, slideHeight } from "../model/geometry";
import { useSlideThumbnails } from "../render/useSlideThumbnails";
import { useEditorStore } from "../store/editorStore";
import { DropUp } from "./DropUp";

/** Slides, from the bottom bar: tap one to go to it, add one at the end, or remove the last. */
export function SlidesMenu({ onClose, showSlide }: { onClose: () => void; showSlide: (slide: number) => void }) {
  const doc = useEditorStore((s) => s.doc);
  const viewSlide = useEditorStore((s) => s.viewSlide);
  const addSlide = useEditorStore((s) => s.addSlide);
  const thumbs = useSlideThumbnails();
  const current = Math.min(viewSlide, doc.slideCount - 1);
  const currentRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    currentRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);

  const add = () => {
    // The canvas grows first, then moves to the new slide.
    if (addSlide()) requestAnimationFrame(() => showSlide(doc.slideCount));
  };

  return (
    <DropUp title="Slides" onClose={onClose}>
      <div className="picks slides" role="group" aria-label="Go to slide" style={{ "--ratio": SLIDE_W / slideHeight(doc.aspect) } as React.CSSProperties}>
        {allSlides(doc).map((i) => (
          <button
            key={i}
            ref={i === current ? currentRef : undefined}
            className="pick"
            aria-current={i === current || undefined}
            aria-label={`Slide ${i + 1}`}
            onClick={() => showSlide(i)}
          >
            <span className="pick-slide">{thumbs[i] && <img src={thumbs[i]} alt="" />}</span>
            {i + 1}
          </button>
        ))}
        <button className="pick" onClick={add} disabled={doc.slideCount >= MAX_SLIDES} aria-label="Add slide">
          <span className="pick-slide slides-add">
            <Plus size={22} aria-hidden />
          </span>
          Add
        </button>
      </div>
      <button className="more-item slides-remove" onClick={removeSlide} disabled={doc.slideCount <= MIN_SLIDES}>
        <Trash2 size={20} aria-hidden />
        Remove last slide
      </button>
    </DropUp>
  );
}

function removeSlide() {
  const { removeLastSlide } = useEditorStore.getState();
  const result = removeLastSlide();
  if (result.ok || result.reason === "min") return;
  const n = result.cutOff.length;
  const ok = window.confirm(
    `${n} element${n === 1 ? " reaches" : "s reach"} into the last slide and will be cut off. Remove the slide anyway?`,
  );
  if (ok) removeLastSlide(true);
}
