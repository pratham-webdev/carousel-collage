import { TriangleAlert } from "lucide-react";
import { SLIDE_W, slideHeight } from "../model/geometry";
import type { Template } from "../model/types";
import { describeEdge, type EdgeIssue } from "./edgeCheck";
import { SlideImage } from "./PostPreview";

/** Width of one slide in the close-up, and its height, in CSS pixels. */
const SHOWN = 380;
const CROP_H = 56;

/** One warning at a time: a close-up, what is wrong, and two answers. */
export function EdgeRow({ issue, more, doc, slides, onFix, onAccept }: {
  issue: EdgeIssue;
  /** How many warnings there are, this one included. */
  more: number;
  doc: Template;
  slides: Blob[];
  /** Given the warning in words, to show again on the canvas. */
  onFix: (reminder: string) => void;
  onAccept: () => void;
}) {
  const { title, where } = describeEdge(issue, doc);
  const scale = SHOWN / SLIDE_W;
  const top = Math.min(0, Math.max(CROP_H - slideHeight(doc.aspect) * scale, CROP_H / 2 - issue.at.y * scale));
  const seam = typeof issue.seam === "number" && issue.seam > 0 && issue.seam < doc.slideCount ? issue.seam : null;
  // The two sides of a seam, or one piece of a slide at an outer edge.
  const crops = seam !== null
    ? [
        { slide: seam - 1, width: 120, left: 120 - SHOWN },
        { slide: seam, width: 120, left: 0 },
      ]
    : [{ slide: issue.slide, width: 248, left: Math.min(0, Math.max(248 - SHOWN, 124 - (issue.at.x - issue.slide * SLIDE_W) * scale)) }];
  return (
    <>
      {crops.every((c) => slides[c.slide]) && (
        <div className="xp-row xp-crops" aria-hidden>
          {crops.map((c) => (
            <div key={c.slide} style={{ width: c.width, height: CROP_H }}>
              <SlideImage blob={slides[c.slide]} style={{ width: SHOWN, left: c.left, top }} />
            </div>
          ))}
        </div>
      )}
      <div className="xp-row xp-note">
        <span className="xp-warn-icon">
          <TriangleAlert size={22} aria-hidden />
        </span>
        <p role="status">
          {title}
          <small>
            {where}
            {more > 1 && <span>1 of {more}</span>}
          </small>
        </p>
        <button className="link-btn" onClick={() => onFix(`${title}, ${where}`)}>Fix</button>
        <button className="link-btn xp-quiet" onClick={onAccept}>Keep it</button>
      </div>
    </>
  );
}
