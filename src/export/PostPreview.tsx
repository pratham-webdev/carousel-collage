import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** How many dots are shown before the row starts to slide. */
const DOTS = 6;

/**
 * The slides in a plain post frame, swiped as they will be once posted.
 * Only the slide on screen and its neighbours hold a picture.
 */
export function PostPreview({ slides, count, ratio, index, onIndex }: {
  slides: Blob[];
  count: number;
  /** Width over height of one slide. */
  ratio: number;
  index: number;
  onIndex: (i: number) => void;
}) {
  const track = useRef<HTMLUListElement>(null);
  const onScroll = () => {
    const el = track.current!;
    onIndex(Math.round(el.scrollLeft / el.clientWidth));
  };
  const step = (by: number) => track.current?.scrollBy({ left: by * track.current.clientWidth, behavior: "smooth" });
  const all = Array.from({ length: count }, (_, i) => i);
  const first = Math.min(Math.max(0, index - 2), Math.max(0, count - DOTS));

  return (
    <div className="xp-stage">
      <div className="xp-post" style={{ "--ratio": ratio } as React.CSSProperties}>
        <div className="xp-post-head" aria-hidden>
          <i />
          <b />
        </div>
        <div className="xp-view" role="region" aria-roledescription="carousel" aria-label="Preview of the post">
          <ul className="xp-track" ref={track} onScroll={onScroll} tabIndex={0}>
            {all.map((i) => (
              <li key={i} role="group" aria-roledescription="slide" aria-label={`Slide ${i + 1} of ${count}`}>
                <div className="xp-slide">{Math.abs(i - index) <= 1 && slides[i] && <SlideImage blob={slides[i]} />}</div>
              </li>
            ))}
          </ul>
          {count > 1 && (
            <>
              <span className="xp-count" aria-hidden>
                {index + 1}/{count}
              </span>
              <button className="xp-arrow xp-prev" onClick={() => step(-1)} disabled={index === 0} aria-label="Previous slide">
                <ChevronLeft size={22} aria-hidden />
              </button>
              <button className="xp-arrow xp-next" onClick={() => step(1)} disabled={index === count - 1} aria-label="Next slide">
                <ChevronRight size={22} aria-hidden />
              </button>
            </>
          )}
        </div>
        {count > 1 && (
          <div className="xp-dots" aria-hidden>
            {all.slice(first, first + DOTS).map((i) => (
              // A small dot at an end of the row: there are more that way.
              <i key={i} className={`${i === index ? "on" : ""}${(i === first && i > 0) || (i === first + DOTS - 1 && i < count - 1) ? " more" : ""}`} />
            ))}
          </div>
        )}
        <p className="xp-sr" role="status">
          Slide {index + 1} of {count}
        </p>
      </div>
    </div>
  );
}

export function SlideImage({ blob, alt = "", style }: { blob: Blob; alt?: string; style?: React.CSSProperties }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url ? <img src={url} alt={alt} style={style} /> : null;
}
