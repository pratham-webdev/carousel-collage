import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { transfer } from "comlink";
import { Calendar, CopyCheck } from "lucide-react";
import { stampFits } from "../canvas/FilmOverlay";
import { drawLook } from "../canvas/overlays";
import { clampFill, fillPlacement } from "../model/photoFit";
import { photoArea } from "../model/shapes";
import type { PhotoFill, PhotoHolder } from "../model/types";
import { wallClock } from "../photos/exifDate";
import { imageWorker } from "../photos/imageWorker";
import { isPhotoLook, lookId, LOOK_LABELS, MENU_LOOKS, menuLook, type PhotoLook } from "../photos/looks";
import { hasFailed, hasPreview, retryPreview, subscribe } from "../photos/photoCache";
import { db } from "../storage/db";
import { photoElements, useEditorStore } from "../store/editorStore";
import { tick } from "../ui/haptics";
import { DropUp } from "./DropUp";

/** Thumbnail pixels: 64×80 on screen at two per pixel. */
const W = 128;
const H = 160;

/** Film's drop-up: the photo in every look, the date stamp, and the same for all photos. */
export function LookPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const setLook = useEditorStore((s) => s.setLook);
  const setStamp = useEditorStore((s) => s.setStamp);
  const newLeak = useEditorStore((s) => s.newLeak);
  const useOnAll = useEditorStore((s) => s.useOnAll);
  const hint = useId();
  const row = useRef<HTMLDivElement>(null);
  const el = doc.elements.find((e) => e.id === id) as PhotoHolder | undefined;
  const fill: PhotoFill | undefined =
    el?.kind === "photo" ? { blobId: el.blobId, takenAt: el.takenAt, ...el.fit } : fills[id];
  const [today] = useState(() => wallClock(Date.now()));
  const look = isPhotoLook(el?.look) ? el.look : undefined;
  // "film" shows as Reel; tapping that moves the photo to "reel".
  const chosen = menuLook(look);
  const failed = useSyncExternalStore(subscribe, () => !!look && !!fill && hasFailed(lookId(fill.blobId, look)));
  const ready = useSyncExternalStore(subscribe, () => !look || !fill || hasPreview(lookId(fill.blobId, look)));
  const { thumbs, retry } = useThumbs(el, fill);

  // The row scrolls: open it with the chosen look in sight.
  useLayoutEffect(() => {
    const on = row.current?.querySelector<HTMLElement>(".on");
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, []);

  if (!el || !fill) return null;
  const photos = photoElements({ doc, fills });
  // Text has no date stamp: the letters would cut it.
  const framed = el.kind === "text" ? undefined : el;
  const stamp = !!framed?.stamp;
  const onAll = photos.every((p) => p.look === el.look && (!framed || p.kind === "text" || !p.stamp === !stamp));
  // The choice is kept either way: the stamp shows once the frame has room.
  const noRoom =
    !!framed?.stamp &&
    !stampFits({
      box: el.box,
      shape: el.kind === "photoFrame" ? el.shape : "rect",
      radius: framed.kind === "photoFrame" ? (framed.shape === "rounded" ? (framed.cornerRadius ?? 24) : 0) : (framed.cornerRadius ?? 0),
      path: el.kind === "photoFrame" ? el.svgPath : undefined,
      date: fill.takenAt ?? today,
      border: framed.border?.width,
    });

  return (
    <DropUp title="Film" onClose={onClose}>
      <div className="look-row" role="radiogroup" aria-label="Film look" ref={row}>
        {[undefined, ...MENU_LOOKS].map((name) => {
          const on = name ? name === chosen : !look;
          // Waiting: for its thumbnail, or for the photo in the chosen look. A thumbnail that failed is null.
          const busy = !!name && !(on && failed) && (thumbs[name] === undefined || (on && !ready));
          return (
            <button
              key={name ?? "off"}
              className={`look${on ? " on" : ""}${busy ? " busy" : ""}`}
              role="radio"
              aria-checked={on}
              aria-busy={busy || undefined}
              aria-describedby={on && look === "sunburn" ? hint : undefined}
              onClick={() => {
                tick();
                // A look that couldn't be made gets another try.
                const again = !!name && hasFailed(lookId(fill.blobId, name));
                if (again) retryPreview(lookId(fill.blobId, name));
                if (name && thumbs[name] === null) retry(name);
                if (name !== look) setLook([id], name);
                else if (name === "sunburn" && !again) newLeak(id);
              }}
            >
              <Thumb thumbs={thumbs} look={name} el={el} photo={fill.blobId} />
              <span>{name ? LOOK_LABELS[name] : "Off"}</span>
            </button>
          );
        })}
      </div>
      {look === "sunburn" && <p className="dropup-hint look-hint" id={hint}>Tap Sunburn again for a new leak</p>}
      {failed && <p className="dropup-hint look-hint warn" role="status">Couldn't make this look. Tap it to try again.</p>}
      {noRoom && <p className="dropup-hint look-hint" role="status">This frame is too small to show the date. It shows once the frame is bigger.</p>}
      <div className="look-acts">
        {framed && (
          <button className={stamp ? "on" : undefined} aria-pressed={stamp} aria-label="Date stamp" onClick={() => { tick(); setStamp(id, !stamp); }}>
            <Calendar size={20} aria-hidden />
            {stamp ? "Date stamp on" : "Date stamp"}
          </button>
        )}
        {!onAll && (
          <button className="look-all" onClick={() => { tick(); useOnAll(id); }}>
            <CopyCheck size={20} aria-hidden />
            Use on all {photos.length}
          </button>
        )}
      </div>
    </DropUp>
  );
}

/** The cropped photo, plain and in each look, small. Kept only while the drop-up is open. */
type Thumbs = { plain?: HTMLCanvasElement } & Partial<Record<PhotoLook, CanvasImageSource | null>>;
/** One opening of the menu on one crop of a photo. */
type Job = { gone: boolean; made: ImageBitmap[]; plain?: HTMLCanvasElement };

function useThumbs(el: PhotoHolder | undefined, fill: PhotoFill | undefined) {
  const [thumbs, setThumbs] = useState<Thumbs>({});
  const current = useRef<Job>({ gone: true, made: [] });
  const blobId = fill?.blobId;
  const { zoom, offsetX, offsetY, rotation } = fill ?? {};
  const area = el && photoArea(el);
  const aspect = area ? area.w / area.h : 1;

  /** Each look on its own: one that fails, or is slow to fetch its table, leaves the others be. */
  const make = async (job: Job, name: PhotoLook) => {
    try {
      const source = await createImageBitmap(job.plain!);
      const result = await imageWorker().look(transfer(source, [source]), name);
      if (job.gone) return result.close();
      job.made.push(result);
      setThumbs((t) => ({ ...t, [name]: result }));
    } catch (err) {
      console.warn(`No ${name} thumbnail`, err);
      if (!job.gone) setThumbs((t) => ({ ...t, [name]: null }));
    }
  };
  const retry = (name: PhotoLook) => {
    setThumbs((t) => ({ ...t, [name]: undefined }));
    void make(current.current, name);
  };

  useEffect(() => {
    if (!blobId) return;
    const job: Job = { gone: false, made: [] };
    current.current = job;
    setThumbs({});
    void (async () => {
      const stored = await db.photos.get(blobId);
      if (!stored || job.gone) return;
      const photo = await createImageBitmap(stored.thumb);
      // Crop as the frame does, then take the middle of that at the thumbnail's shape.
      const plain = document.createElement("canvas");
      plain.width = W;
      plain.height = H;
      const g = plain.getContext("2d")!;
      const fw = Math.max(W, H * aspect);
      const fh = fw / aspect;
      const fit = clampFill({ zoom: zoom!, offsetX: offsetX!, offsetY: offsetY!, rotation: rotation! }, fw, fh, photo.width, photo.height);
      const p = fillPlacement(fit, fw, fh, photo.width, photo.height);
      g.imageSmoothingQuality = "high";
      g.translate(p.x - (fw - W) / 2, p.y - (fh - H) / 2);
      g.rotate((p.rotation * Math.PI) / 180);
      g.scale(p.scale, p.scale);
      g.drawImage(photo, -photo.width / 2, -photo.height / 2);
      photo.close();
      if (job.gone) return;
      job.plain = plain;
      setThumbs({ plain });
      for (const name of MENU_LOOKS) void make(job, name);
    })().catch((err) => {
      console.warn("No look thumbnails", err);
      if (!job.gone) setThumbs(Object.fromEntries(MENU_LOOKS.map((name) => [name, null])));
    });
    return () => {
      job.gone = true;
      for (const bitmap of job.made) bitmap.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blobId, zoom, offsetX, offsetY, rotation, aspect]);

  return { thumbs, retry };
}

/** One thumbnail: the pixels, then the look's overlay as on a frame one slide wide. */
function Thumb({ thumbs, look, el, photo }: { thumbs: Thumbs; look?: PhotoLook; el: PhotoHolder; photo: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const image = (look && thumbs[look]) ?? thumbs.plain;
  const made = !!look && !!thumbs[look];
  useLayoutEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g || !image) return;
    g.clearRect(0, 0, W, H);
    g.drawImage(image, 0, 0, W, H);
    if (!look || !made) return;
    g.save();
    g.scale(W / 1080, W / 1080);
    drawLook(g, { look, id: el.id, photo, leak: el.leak, shape: "rect", w: 1080, h: (1080 * H) / W });
    g.restore();
  }, [image, made, look, el.id, el.leak, photo]);
  return <canvas ref={ref} width={W} height={H} aria-hidden />;
}
