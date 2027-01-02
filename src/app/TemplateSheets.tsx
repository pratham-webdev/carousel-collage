/** What can be done with a saved template: rename, send or delete it, and open one someone sent. */
import { Check, Image as ImageIcon, PenLine, Share2, Trash2, Type } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { downloadBlob, timeStamp } from "../lib/download";
import { plural } from "../lib/plural";
import type { Template } from "../model/types";
import { storedPhoto, type PhotoOf } from "../render/templatePicture";
import { addTemplate, goesAlong, makeTemplateFile, TemplateFileError, type ReadTemplate, type TooMuch } from "../storage/templateFile";
import { BottomSheet } from "../ui/BottomSheet";
import { over, TemplatePicture } from "../ui/TemplatePicture";

export function TemplateMenu({ template, onRename, onSend, onDelete, onClose }: {
  template: Template; onRename: () => void; onSend: () => void; onDelete: () => void; onClose: () => void;
}) {
  return (
    <BottomSheet label={template.name} onClose={onClose}>
      <strong className="sheet-name">{template.name}</strong>
      <button className="more-item" onClick={onRename}><PenLine size={22} aria-hidden />Rename</button>
      <button className="more-item" onClick={onSend}><Share2 size={22} aria-hidden />Send as a file</button>
      <button className="more-item tool-danger" onClick={onDelete}><Trash2 size={22} aria-hidden />Delete</button>
    </BottomSheet>
  );
}

/** Frames to fill, as the cards count them: the ones without a kept photo. */
export const toAdd = (t: Template) => t.elements.filter((e) => e.kind === "photoFrame" && !t.kept?.[e.id]).length;

const GREY = { grey: true };

/** A tick on each photo that is part of the template. */
const Ticks = ({ template }: { template: Template }) => (
  <>
    {template.elements.filter((e) => template.kept?.[e.id]).map((e) => (
      <span key={e.id} className="tpl-keep on" style={over(template, e.box)}><Check size={15} strokeWidth={3} aria-hidden /></span>
    ))}
  </>
);

const canSend = (file: File) => typeof navigator.share === "function" && !!navigator.canShare?.({ files: [file] });

const TOO_MUCH: Record<TooMuch, string> = {
  items: "too many items. Take some out",
  text: "too much text. Shorten it",
  outlines: "too many drawn shapes. Take some out",
  shadows: "too many shadows. Turn some off",
  area: "too many large items. Take some out or make them smaller",
  looks: "too many kept photos in text or with a film look. Keep fewer",
  all: "too much in it altogether. Take some out",
};

/** What goes along, said before it goes. */
export function SendSheet({ template, onClose, onSaved }: { template: Template; onClose: () => void; onSaved: () => void }) {
  // Made while the sheet is read: sharing only works straight from a tap.
  const [made, setMade] = useState<{ file: File; cropped: boolean } | null>(null);
  const file = made?.file ?? null;
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const { photos, texts, stamps } = useMemo(() => goesAlong(template), [template]);

  useEffect(() => {
    let alive = true;
    makeTemplateFile(template, storedPhoto).then(
      (done) => alive && setMade(done),
      (err: unknown) => {
        console.error("Couldn't make the file", err);
        if (!alive) return;
        const { why, what } = err instanceof TemplateFileError ? err : {};
        setError(
          what ? `This has ${TOO_MUCH[what]}, then save it again.`
          : why === "big" ? "Too big to send. Save it again with fewer photos kept."
          : "This template can't be sent. A part of it is missing or out of range.",
        );
      },
    );
    return () => {
      alive = false;
    };
  }, [template]);

  const download = (f: File) => {
    downloadBlob(f, f.name.replace(/\.txt$/, `-${timeStamp()}.txt`));
    onSaved();
    onClose();
  };

  const send = async () => {
    if (!file || busy.current) return;
    if (!canSend(file)) return download(file);
    busy.current = true;
    try {
      await navigator.share({ files: [file] });
      onClose();
    } catch (err) {
      busy.current = false;
      if ((err as { name?: string }).name === "AbortError") return; // closed the share sheet
      console.warn("Sharing failed", err);
      download(file);
    }
  };

  return (
    <BottomSheet label={`Send ${template.name}`} onClose={onClose}>
      <div className="tpl-sheet">
        <h2>Send “{template.name}”</h2>
        <TemplatePicture doc={template} fills={template.kept ?? {}} photoOf={storedPhoto} style={GREY}>
          <Ticks template={template} />
        </TemplatePicture>
        <ul className="tpl-goes">
          <li><ImageIcon size={20} aria-hidden />{photos ? `${plural(photos, "photo")} you kept` : "No photos"}</li>
          {texts > 0 && <li><Type size={20} aria-hidden />Your words, {texts} text {texts === 1 ? "box" : "boxes"}</li>}
        </ul>
        <p className="muted tpl-hint">
          {photos ? "The other photos stay on this phone." : "Your photos stay on this phone."}
          {stamps && " The date stamp on a kept photo isn't sent."}
        </p>
        {made?.cropped && <p className="muted tpl-hint">Kept photos are sent whole, with any part you cropped off.</p>}
        {error && <p className="warn" role="alert">{error}</p>}
        <button className="btn btn-primary wide" disabled={!file} onClick={() => void send()}>
          {!file && !error ? "Preparing…" : file && !canSend(file) ? "Save the file" : "Send"}
        </button>
      </div>
    </BottomSheet>
  );
}

/** A file someone sent: shown first, stored only on Add. */
export function ReceiveSheet({ read, onClose, onAdded }: { read: ReadTemplate; onClose: () => void; onAdded: () => void }) {
  const { template, photos } = read;
  const busy = useRef(false);
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const photoOf = useMemo<PhotoOf>(() => async (id) => photos.get(id)?.preview, [photos]);
  const come = photos.size;

  const add = async () => {
    if (busy.current) return;
    busy.current = true;
    setAdding(true);
    setFailed(false);
    try {
      await addTemplate(read);
      onAdded();
      onClose();
    } catch (err) {
      console.error("Couldn't add the template", err);
      busy.current = false;
      setAdding(false);
      setFailed(true);
    }
  };

  return (
    <BottomSheet label="Add this template?" onClose={onClose}>
      <div className="tpl-sheet">
        <h2>Add this template?</h2>
        <TemplatePicture doc={template} fills={template.kept ?? {}} photoOf={photoOf} style={GREY} />
        <div>
          <strong className="tpl-name">{template.name}</strong>
          <p className="muted tpl-hint">
            {plural(template.slideCount, "slide")}, {plural(toAdd(template), "photo")} to add.
            {come > 0 && ` ${plural(come, "photo")} ${come === 1 ? "comes" : "come"} with it.`}
          </p>
        </div>
        {failed && <p className="warn" role="alert">Couldn't save. The phone may be out of space.</p>}
        <button className="btn btn-primary wide" disabled={adding} onClick={() => void add()}>Add to Templates</button>
        <button className="btn wide" onClick={onClose}>Cancel</button>
      </div>
    </BottomSheet>
  );
}
