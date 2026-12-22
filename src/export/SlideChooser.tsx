import { useEffect, useState } from "react";
import { SLIDE_W, slideHeight } from "../model/geometry";
import { plural } from "../lib/plural";
import { renderSlideThumbnail } from "../render/thumbnail";
import { useEditorStore } from "../store/editorStore";
import { allSlides } from "./exportSlides";

/** Small pictures of every slide, each filled in as it is drawn. */
function useSlideThumbnails(): (string | undefined)[] {
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const [urls, setUrls] = useState<(string | undefined)[]>([]);
  useEffect(() => {
    let left = false;
    const made: string[] = [];
    void (async () => {
      for (const i of allSlides(doc)) {
        const blob = await renderSlideThumbnail(doc, fills, i).catch(() => null);
        if (left) return;
        if (!blob) continue; // the slide keeps its number and tick
        const url = URL.createObjectURL(blob);
        made.push(url);
        setUrls((u) => Object.assign([...u], { [i]: url }));
      }
    })();
    return () => {
      left = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [doc, fills]);
  return urls;
}

/** Tick the slides to export. `chosen` holds slide indexes in slide order. */
export function SlideChooser({ chosen, onChange }: { chosen: number[]; onChange: (slides: number[]) => void }) {
  const doc = useEditorStore((s) => s.doc);
  const thumbs = useSlideThumbnails();
  const all = allSlides(doc);
  const allOn = chosen.length === all.length;
  return (
    <>
      <div className="pick-head">
        <p className="small" role="status">
          {chosen.length} of {plural(all.length, "slide")}
        </p>
        <button className="link-btn" onClick={() => onChange(allOn ? [] : all)}>
          {allOn ? "Clear all" : "Select all"}
        </button>
      </div>
      <div className="picks" role="group" aria-label="Slides to export" style={{ "--ratio": SLIDE_W / slideHeight(doc.aspect) } as React.CSSProperties}>
        {all.map((i) => (
          <label key={i} className="pick">
            <input
              type="checkbox"
              checked={chosen.includes(i)}
              onChange={(e) => onChange(all.filter((s) => (s === i ? e.target.checked : chosen.includes(s))))}
            />
            <span className="pick-slide">{thumbs[i] && <img src={thumbs[i]} alt="" />}</span>
            Slide {i + 1}
          </label>
        ))}
      </div>
    </>
  );
}
