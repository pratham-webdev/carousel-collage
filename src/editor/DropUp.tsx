import { X } from "lucide-react";

/** A panel that rises from the bottom bar, above the thumb (phone first). */
export function DropUp({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="dropup" role="dialog" aria-label={title}>
      <div className="dropup-head">
        <h3>{title}</h3>
        <button className="tb-btn" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}>
          <X size={20} aria-hidden />
        </button>
      </div>
      <div className="dropup-body">{children}</div>
    </div>
  );
}
