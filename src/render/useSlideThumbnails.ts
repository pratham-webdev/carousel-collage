import { useEffect, useState } from "react";
import { allSlides } from "../export/exportSlides";
import { useEditorStore } from "../store/editorStore";
import { renderSlideThumbnail } from "./thumbnail";

/** Small pictures of every slide, each filled in as it is drawn. */
export function useSlideThumbnails(): (string | undefined)[] {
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
        if (!blob) continue; // the slide keeps its number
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
