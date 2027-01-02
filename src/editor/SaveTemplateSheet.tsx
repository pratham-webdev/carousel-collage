import { showsPhoto } from "../model/shapes";
import { Check } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { db, type StoredTemplate } from "../storage/db";
import { newId } from "../storage/projects";
import { droppedPhotos, freeName, saveUserTemplate, startTicked, templateFromDoc, USER_TEMPLATE_PREFIX } from "../storage/templates";
import { storedPhoto } from "../render/templatePicture";
import { forgetTemplateThumbnail } from "../render/templateThumb";
import { useEditorStore } from "../store/editorStore";
import { BottomSheet } from "../ui/BottomSheet";
import { over, TemplatePicture } from "../ui/TemplatePicture";

/**
 * Save this carousel as a template: all of it in a picture, your photos faint,
 * each one kept with a tap. The name is filled in and the keyboard stays down.
 */
export function SaveTemplateSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  // As it is when the sheet opens; nothing can change it while the sheet is up.
  const [{ doc, fills, meta }] = useState(() => useEditorStore.getState());
  const [keep, setKeep] = useState<ReadonlySet<string>>(new Set());
  /** Null until the saved templates have been read; undefined when this came from none. */
  const [target, setTarget] = useState<StoredTemplate | null | undefined>(null);
  const [name, setName] = useState("");
  const typed = useRef(false);
  const [newTemplate] = useState(() => USER_TEMPLATE_PREFIX + newId());
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const photos = useMemo(() => doc.elements.filter((e) => showsPhoto(e, fills)), [doc, fills]);
  const style = useMemo(() => ({ grey: true, faint: new Set(photos.filter((e) => !keep.has(e.id)).map((e) => e.id)) }), [photos, keep]);

  useEffect(() => {
    // The sheet would otherwise focus the first thing in it, and the name must wait to be tapped.
    heading.current?.focus();
    const from = meta.savedTemplateId ?? (meta.templateId?.startsWith(USER_TEMPLATE_PREFIX) ? meta.templateId : undefined);
    void db.templates.toArray().catch(() => []).then((all) => {
      const found = all.find((t) => t.id === from);
      setTarget(found);
      // What that template keeps is still ticked, so Replace doesn't drop it unasked.
      const ticked = found ? startTicked(found, doc, fills) : [];
      if (ticked.length) setKeep((prev) => new Set([...prev, ...ticked]));
      if (!typed.current) setName(freeName(found?.name ?? meta.name, all.map((t) => t.name)));
    });
  }, [meta, doc, fills]);

  const save = async (replace?: StoredTemplate) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setFailed(false);
    const id = replace?.id ?? newTemplate;
    try {
      await saveUserTemplate(templateFromDoc(doc, replace?.name ?? (name.trim() || meta.name), id, { fills, keep }));
      forgetTemplateThumbnail(id);
      useEditorStore.getState().setSavedTemplate(id);
      onSaved();
      onClose();
    } catch (err) {
      console.error("Couldn't save the template", err);
      setFailed(true);
      busy.current = false;
      setSaving(false);
    }
  };

  const toggle = (id: string) =>
    setKeep((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const off = saving || target === null || doc.elements.length === 0;
  const lost = target ? droppedPhotos(target, doc, fills, keep) : 0;

  return (
    <BottomSheet label="Save as template" onClose={onClose}>
      <form
        className="tpl-sheet"
        onSubmit={(e) => {
          e.preventDefault();
          if (!off) void save();
        }}
      >
        <h2 ref={heading} tabIndex={-1}>Save as template</h2>
        <TemplatePicture doc={doc} fills={fills} photoOf={storedPhoto} style={style}>
          {photos.map((el, i) => (
            <button
              key={el.id}
              data-id={el.id}
              type="button"
              className={`tpl-keep${keep.has(el.id) ? " on" : ""}`}
              style={over(doc, el.box)}
              aria-pressed={keep.has(el.id)}
              aria-label={`Keep photo ${i + 1}`}
              onClick={() => toggle(el.id)}
            >
              {keep.has(el.id) && <Check size={15} strokeWidth={3} aria-hidden />}
            </button>
          ))}
        </TemplatePicture>
        {photos.length > 0 && <p className="muted tpl-hint">Faint photos are left out. Tap one to keep it.</p>}
        <input
          className="search"
          aria-label="Template name"
          value={name}
          maxLength={80}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => {
            typed.current = true;
            setName(e.target.value);
          }}
        />
        {failed && <p className="warn" role="alert">Couldn't save. The phone may be out of space.</p>}
        <button className="btn btn-primary wide" disabled={off}>{target ? "Save as new" : "Save template"}</button>
        {target && (
          <button type="button" className="btn wide tpl-replace" disabled={off} aria-describedby={lost ? "tpl-lost" : undefined} onClick={() => void save(target)}>
            Replace “{target.name}”
          </button>
        )}
        {lost > 0 && (
          <p id="tpl-lost" className="muted tpl-hint">The {lost} {lost === 1 ? "photo" : "photos"} kept before will be left out if you replace.</p>
        )}
      </form>
    </BottomSheet>
  );
}
