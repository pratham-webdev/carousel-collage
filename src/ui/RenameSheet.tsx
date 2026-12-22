import { useEffect, useRef, useState } from "react";
import { slug } from "../lib/slug";
import { BottomSheet } from "./BottomSheet";

export function RenameSheet({ name, onSave, onClose }: { name: string; onSave: (name: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(name);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  const next = value.trim();
  return (
    <BottomSheet label="Rename" onClose={onClose}>
      <form
        className="rename"
        onSubmit={(e) => {
          e.preventDefault();
          if (!next) return;
          if (next !== name) onSave(next);
          onClose();
        }}
      >
        <label htmlFor="project-name">Rename</label>
        <input
          ref={field}
          id="project-name"
          className="search"
          value={value}
          maxLength={80}
          autoComplete="off"
          enterKeyHint="done"
          aria-describedby="project-files"
          onChange={(e) => setValue(e.target.value)}
        />
        <p id="project-files" className="muted small">Exported files start with {slug(next)}</p>
        <button className="btn btn-primary wide" disabled={!next}>Save</button>
      </form>
    </BottomSheet>
  );
}
