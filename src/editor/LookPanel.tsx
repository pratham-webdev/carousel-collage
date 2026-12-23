import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { transfer } from "comlink";
import { Calendar, CopyCheck } from "lucide-react";
import { stampFits } from "../canvas/FilmOverlay";
import { drawLook } from "../canvas/overlays";
import { clampFill, fillPlacement } from "../model/photoFit";
import type { PhotoElement, PhotoFill, PhotoFrameElement } from "../model/types";
import { wallClock } from "../photos/exifDate";
import { imageWorker } from "../photos/imageWorker";
import { isPhotoLook, lookId, LOOK_KIND, LOOK_LABELS, MENU_LOOKS, menuLook, type PhotoLook } from "../photos/looks";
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
  const el = doc.elements.find((e) => e.id === id) as PhotoElement | PhotoFrameElement | undefined;
  const fill: PhotoFill | undefined =
    el?.kind === "photo" ? { blobId: el.blobId, takenAt: el.takenAt, ...el.fit } : fills[id];
  const [today] = useState(() => wallClock(Date.now()));
  const look = isPhotoLook(el?.look) ? el.look : undefined;
  // An older version shows as its current entry, which then keeps drawing what the photo has.
  const chosen = menuLook(look);
  const failed = useSyncExternalStore(subscribe, () => !!look && !!fill && hasFailed(lookId(fill.blobId, look)));
  const ready = useSyncExternalStore(subscribe, () => !look || !fill || hasPreview(lookId(fill.blobId, look)));
  const thumbs = useThumbs(el, fill, look);

  // The row scrolls: open it with the chosen look in sight.
  useLayoutEffect(() => {
    const on = row.current?.querySelector<HTMLElement>(".on");
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, []);

  if (!el || !fill) return null;
  const photos = photoElements({ doc, fills });
  const onAll = photos.every((p) => p.look === el.look && !p.stamp === !el.stamp);
  // The choice is kept either way: the stamp shows once the frame has room.
  const noRoom =
    !!el.stamp &&
    !stampFits({
      box: el.box,
      shape: el.kind === "photoFrame" ? el.shape : "rect",
      radius: el.kind === "photoFrame" ? (el.shape === "rounded" ? (el.cornerRadius ?? 24) : 0) : (el.cornerRadius ?? 0),
      path: el.kind === "photoFrame" ? el.svgPath : undefined,
      look: failed ? undefined : look,
      date: fill.takenAt ?? today,
    });

  return (
    <DropUp title="Film" onClose={onClose}>
      <div className="look-row" role="radiogroup" aria-label="Film look" ref={row}>
        {[undefined, ...MENU_LOOKS].map((name) => {
          const on = name ? name === chosen : !look;
          const shown = name && on ? look : name;
          const busy = !!shown && !(on && failed) && !thumbs.failed && (!thumbs[shown] || (on && !ready));
          return (
            <button
              key={name ?? "off"}
              className={`look${on ? " on" : ""}${busy ? " busy" : ""}`}
              role="radio"
              aria-checked={on}
              aria-busy={busy || undefined}
              aria-describedby={on && look && LOOK_KIND[look] === "sunburn" ? hint : undefined}
              onClick={() => {
                tick();
                // A look that couldn't be made gets another try.
                const again = !!shown && hasFailed(lookId(fill.blobId, shown));
                if (again) retryPreview(lookId(fill.blobId, shown));
                if (!on) setLook([id], name);
                else if (shown && LOOK_KIND[shown] === "sunburn" && !again) newLeak(id);
              }}
            >
              <Thumb thumbs={thumbs} look={shown} el={el} photo={fill.blobId} />
              <span>{name ? LOOK_LABELS[name] : "Off"}</span>
            </button>
          );
        })}
      </div>
      {look && LOOK_KIND[look] === "sunburn" && <p className="dropup-hint look-hint" id={hint}>Tap Sunburn again for a new leak</p>}
      {failed && <p className="dropup-hint look-hint warn" role="status">Couldn't make this look. Tap it to try again.</p>}
      {noRoom && <p className="dropup-hint look-hint" role="status">This frame is too small to show the date. It shows once the frame is bigger.</p>}
      <div className="look-acts">
        <button className={el.stamp ? "on" : undefined} aria-pressed={!!el.stamp} aria-label="Date stamp" onClick={() => { tick(); setStamp(id, !el.stamp); }}>
          <Calendar size={20} aria-hidden />
          {el.stamp ? "Date stamp on" : "Date stamp"}
        </button>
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
type Thumbs = { plain?: HTMLCanvasElement; failed?: boolean } & Partial<Record<PhotoLook, CanvasImageSource>>;

/** The menu's looks, and the older one the photo has, if any. */
function useThumbs(el: PhotoElement | PhotoFrameElement | undefined, fill: PhotoFill | undefined, has: PhotoLook | undefined): Thumbs {
  const [thumbs, setThumbs] = useState<Thumbs>({});
  const blobId = fill?.blobId;
  const { zoom, offsetX, offsetY, rotation } = fill ?? {};
  const aspect = el ? el.box.w / el.box.h : 1;

  useEffect(() => {
    if (!blobId) return;
    let gone = false;
    const made: ImageBitmap[] = [];
    setThumbs({});
    void (async () => {
      const stored = await db.photos.get(blobId);
      if (!stored || gone) return;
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
      if (gone) return;
      setThumbs({ plain });
      // One at a time; each fills in as it's ready.
      for (const name of MENU_LOOKS) {
        const source = await createImageBitmap(plain);
        const result = await imageWorker().look(transfer(source, [source]), name);
        if (gone) return result.close();
        made.push(result);
        setThumbs((t) => ({ ...t, [name]: result }));
      }
    })().catch((err) => {
      console.warn("No look thumbnails", err);
      setThumbs((t) => ({ ...t, failed: true }));
    });
    return () => {
      gone = true;
      for (const bitmap of made) bitmap.close();
    };
  }, [blobId, zoom, offsetX, offsetY, rotation, aspect]);

  // An older look is made too, to show on its entry. Apart, so that leaving it doesn't remake the rest.
  const older = has && menuLook(has) !== has && menuLook(has) ? has : undefined;
  const { plain } = thumbs;
  useEffect(() => {
    if (!older || !plain) return;
    let gone = false;
    let made: ImageBitmap | undefined;
    void (async () => {
      const source = await createImageBitmap(plain);
      const result = await imageWorker().look(transfer(source, [source]), older);
      if (gone) return result.close();
      made = result;
      setThumbs((t) => ({ ...t, [older]: result }));
    })().catch((err) => {
      console.warn("No look thumbnail", err);
      setThumbs((t) => ({ ...t, failed: true }));
    });
    return () => {
      gone = true;
      made?.close();
      setThumbs((t) => ({ ...t, [older]: undefined }));
    };
  }, [older, plain]);

  return thumbs;
}

/** One thumbnail: the pixels, then the look's overlay as on a frame one slide wide. */
function Thumb({ thumbs, look, el, photo }: { thumbs: Thumbs; look?: PhotoLook; el: PhotoElement | PhotoFrameElement; photo: string }) {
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
