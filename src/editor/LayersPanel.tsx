import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp, GripVertical, Group, Lock } from "lucide-react";
import { clamp } from "../model/geometry";
import { withGroups } from "../model/groups";
import { useEditorStore } from "../store/editorStore";
import { tick } from "../ui/haptics";
import { DropUp } from "./DropUp";
import { LayerPic } from "./LayerPic";
import { canReorder, idsOf, itemName, itemsOnSlide, landsIn, moveRow, rowsOf, rowsWhile, type Row } from "./layers";

/** Dragging this close to the top or bottom of the list scrolls it, px. */
const EDGE_PX = 48;
/** The list starts to scroll only once the finger has moved this far. */
const SLOP_PX = 6;
/** How long a finger rests on a row before it selects several, ms. */
const HOLD_MS = 400;
/** Fastest scroll while dragging, px a second. */
const SPEED = 500;

type Drag = {
  pointer: number;
  row: HTMLElement;
  /** The rows that stay while it is dragged: a group's items are away. */
  rows: Row[];
  from: number;
  to: number;
  startY: number;
  y: number;
  startScroll: number;
  moved: boolean;
  frame: number;
  stop: () => void;
};

/**
 * The Layers drop-up: what is on the slide, front first. Tap a row to select it,
 * or hold it to select several, which puts ticks on the rows;
 * drag its grip, or use the arrows, to change the order. The list shows the slide
 * it was opened on until you swipe the canvas. A group is one row, which opens
 * to show its items.
 */
export function LayersPanel({ focusOnOpen, onShow }: {
  /** Set when the button was pressed from a keyboard: the focus moves into the panel, once. */
  focusOnOpen: React.RefObject<boolean>;
  onShow: (id: string, cover: number) => void;
}) {
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const mode = useEditorStore((s) => s.meta.mode);
  const selectedId = useEditorStore((s) => s.selectedId);
  const pinned = useEditorStore((s) => s.layersSlide) ?? 0;
  const setLayersSlide = useEditorStore((s) => s.setLayersSlide);
  const select = useEditorStore((s) => s.select);
  const picked = useEditorStore((s) => s.picked);
  const pick = useEditorStore((s) => s.pick);
  const togglePick = useEditorStore((s) => s.togglePick);
  const setLocked = useEditorStore((s) => s.setLocked);
  const groupId = useEditorStore((s) => s.groupId);
  const selectGroup = useEditorStore((s) => s.selectGroup);
  const picking = picked.length > 0 && !groupId;
  const setElements = useEditorStore((s) => s.setElements);
  const slide = Math.min(pinned, doc.slideCount - 1);
  // The listed slide was removed: keep the last one, for the canvas too.
  useEffect(() => {
    if (pinned !== slide) setLayersSlide(slide);
  }, [pinned, slide, setLayersSlide]);
  /** The groups that are open. One is too while an item of it is selected. */
  const [opened, setOpened] = useState<readonly string[]>([]);
  const entered = doc.elements.find((e) => e.id === selectedId)?.group;
  const rows = rowsOf(itemsOnSlide(doc, slide, mode), (g) => g === entered || opened.includes(g));
  const order = rows.map((r) => r.id).join();
  const chosenId = groupId ? `group-${groupId}` : selectedId;
  const nameOf = (row: Row) => (row.kind === "group" ? `Group of ${doc.elements.filter((e) => e.group === row.group).length}` : itemName(row.el, fills));
  const toggleGroup = (group: string, open: boolean) => {
    setOpened(open ? [...opened, group] : opened.filter((g) => g !== group));
    // Its selected item would be out of sight.
    if (!open && group === entered) selectGroup(group);
  };
  const list = useRef<HTMLOListElement>(null);
  const drag = useRef<Drag | null>(null);
  const [said, setSaid] = useState("");

  // Sit on top of the tray, whatever its height.
  const [bottom, setBottom] = useState(0);
  const measure = () => setBottom(document.querySelector(".actionbar")?.getBoundingClientRect().height ?? 0);
  useLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const rowOf = (id: string) => list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
  /** Bring the item out from under this panel. */
  const show = (id: string) => {
    const panel = document.querySelector<HTMLElement>(".ly-panel");
    const tray = document.querySelector<HTMLElement>(".actionbar");
    if (panel && tray) onShow(id, tray.offsetHeight + panel.offsetHeight);
  };
  useEffect(() => {
    const chosen = rows.find((r) => r.id === chosenId);
    if (chosen) show(idsOf(chosen)[0]);
    if (focusOnOpen.current) (list.current?.querySelector<HTMLElement>("[aria-current] .ly-row") ?? list.current?.querySelector<HTMLElement>(".ly-row"))?.focus();
    focusOnOpen.current = false;
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The selected row, chosen here or on the canvas, is always in sight.
  useLayoutEffect(() => {
    if (chosenId) rowOf(chosenId)?.scrollIntoView({ block: "nearest" });
  }, [chosenId, slide, order, bottom]);

  // ----- moving rows -----
  /** Where the rows were before a move, to slide them from there. */
  const before = useRef<Map<string, number> | null>(null);
  /** The button that was used, to keep the focus on: moving its row drops it. */
  const refocus = useRef<HTMLElement | null>(null);
  const shown = () => ([...(list.current?.children ?? [])] as HTMLElement[]).filter((li) => !li.hidden);
  const remember = () => {
    before.current = new Map(
      shown().map((li) => [li.dataset.id!, li.getBoundingClientRect().top]),
    );
  };
  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (refocus.current?.isConnected) refocus.current.focus({ preventScroll: true });
    refocus.current = null;
    if (!from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const li of list.current?.children ?? []) {
      const dy = (from.get((li as HTMLElement).dataset.id!) ?? NaN) - li.getBoundingClientRect().top;
      if (dy) li.animate([{ translate: `0 ${dy}px` }, { translate: "0 0" }], { duration: 180, easing: "ease-out" });
    }
  });

  /** Move the row at `from` of these to `to`: one step of undo. `button` keeps the focus. */
  const move = (rows: Row[], from: number, to: number, button: HTMLElement | null = null) => {
    const next = moveRow(doc.elements, rows, from, to, mode === "template" ? doc.elements.at(-1)?.id : undefined);
    if (next === doc.elements) return;
    refocus.current = button;
    remember();
    setElements(next);
    setSaid(`${nameOf(rows[from])}, ${to + 1} of ${rows.length}`);
  };
  const step = (row: Row, by: number, button: HTMLElement) => {
    const all = rowsWhile(rows, row);
    const from = all.indexOf(row);
    move(all, from, from + by, button);
  };

  /** Lay the lifted row under the finger and mark where it would land. */
  const follow = () => {
    const d = drag.current;
    const ol = list.current;
    if (!d || !ol) return;
    const items = shown();
    const last = items[items.length - 1];
    const dy = d.y - d.startY + ol.scrollTop - d.startScroll;
    d.row.style.translate = `0 ${clamp(dy, -d.row.offsetTop, last.offsetTop + last.offsetHeight - d.row.offsetTop - d.row.offsetHeight)}px`;
    const box = ol.getBoundingClientRect();
    const at = clamp(d.y, box.top, box.bottom) - box.top + ol.scrollTop;
    d.to = items.filter((li) => li !== d.row && li.offsetTop + li.offsetHeight / 2 < at).length;
    for (const li of items) {
      delete li.dataset.drop;
      delete li.dataset.into;
    }
    if (d.to === d.from) return;
    items[d.to].dataset.drop = d.to < d.from ? "above" : "below";
    if (landsIn(d.rows, d.from, d.to)) items[d.to].dataset.into = "";
  };

  const drop = (keep: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    d.stop();
    remember();
    for (const li of (list.current?.children ?? []) as HTMLCollectionOf<HTMLElement>) {
      delete li.dataset.drop;
      delete li.dataset.into;
      li.hidden = false;
    }
    if (list.current) list.current.style.minHeight = "";
    delete d.row.dataset.lift;
    d.row.style.translate = "";
    if (keep && d.to !== d.from) move(d.rows, d.from, d.to);
    else setSaid(""); // a render, which slides the row back
  };
  // An item deleted or undone mid-drag: let go, the rows are not what they were.
  useEffect(() => () => drop(false), [order]); // eslint-disable-line react-hooks/exhaustive-deps

  const grab = (e: React.PointerEvent<HTMLButtonElement>, lifted: Row) => {
    if (drag.current || e.button !== 0) return;
    const row = e.currentTarget.closest("li")!;
    const ol = list.current!;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    row.dataset.lift = "";
    const startScroll = ol.scrollTop;
    const staying = rowsWhile(rows, lifted);
    const from = staying.indexOf(lifted);
    // The panel keeps its height, or the list would slide from under the finger.
    ol.style.minHeight = `${ol.offsetHeight}px`;
    for (const li of ol.children as HTMLCollectionOf<HTMLElement>) li.hidden = !staying.some((r) => r.id === li.dataset.id);
    tick();
    // Escape puts the row back, and must not also close the panel.
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      drop(false);
    };
    window.addEventListener("keydown", onKey, true);
    let then = performance.now();
    const scroll = (now: number) => {
      const d = drag.current;
      if (!d) return;
      const box = ol.getBoundingClientRect();
      // A short list gets narrower edges, so there is room to drag without scrolling.
      const edge = Math.min(EDGE_PX, box.height / 4);
      // Only the edge you are heading for: a row picked up near one must not run the other way.
      const up = d.y < d.startY - SLOP_PX ? Math.min(0, d.y - box.top - edge) : 0;
      const down = d.y > d.startY + SLOP_PX ? Math.max(0, d.y - box.bottom + edge) : 0;
      const over = up + down;
      if (over) {
        ol.scrollTop += clamp(over / edge, -1.5, 1.5) * SPEED * ((now - then) / 1000);
        follow();
      }
      then = now;
      d.frame = requestAnimationFrame(scroll);
    };
    const d: Drag = {
      pointer: e.pointerId, row, rows: staying, from, to: from, startY: e.clientY, y: e.clientY, startScroll, moved: false,
      frame: requestAnimationFrame(scroll),
      stop: () => {
        cancelAnimationFrame(d.frame);
        window.removeEventListener("keydown", onKey, true);
      },
    };
    drag.current = d;
  };
  const dragging = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    d.y = e.clientY;
    d.moved ||= Math.abs(e.clientY - d.startY) > SLOP_PX;
    if (d.moved) follow();
  };
  const release = (e: React.PointerEvent, keep: boolean) => {
    if (drag.current?.pointer === e.pointerId) drop(keep);
  };

  // ----- selecting several -----
  /** The row being held, and whether the hold has just done its work: then the click that follows is not a tap. */
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);
  const dropHold = () => {
    window.clearTimeout(hold.current?.timer);
    hold.current = null;
  };
  useEffect(() => dropHold, []);
  const startHold = (e: React.PointerEvent, row: Row, locked: boolean) => {
    held.current = false;
    dropHold();
    if (picking || locked || e.button !== 0) return;
    const base = groupId ? picked : selectedId && !doc.elements.some((x) => x.id === selectedId && x.locked) ? [selectedId] : [];
    hold.current = {
      x: e.clientX, y: e.clientY,
      timer: window.setTimeout(() => {
        hold.current = null;
        held.current = true;
        tick();
        pick([...base, ...idsOf(row)]);
      }, HOLD_MS),
    };
  };
  const moveHold = (e: React.PointerEvent) => {
    const h = hold.current;
    if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > SLOP_PX) dropHold();
  };
  const isLocked = (row: Row) => (row.kind === "group" ? row.els.some((el) => el.locked) : !!row.el.locked);
  /** A finger sliding down the ticks gives every row it crosses what the first one got. */
  const run = useRef<{ pointer: number; on: boolean; base: string[]; from: number } | null>(null);
  const startRun = (e: React.PointerEvent, i: number) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    run.current = { pointer: e.pointerId, on: !picked.includes(idsOf(rows[i])[0]), base: picked, from: i };
  };
  const moveRun = (e: React.PointerEvent) => {
    const r = run.current;
    const items = [...(list.current?.children ?? [])] as HTMLElement[];
    if (!r || r.pointer !== e.pointerId || !items.length) return;
    const past = items.findIndex((li) => e.clientY < li.getBoundingClientRect().bottom);
    const at = past < 0 ? items.length - 1 : past;
    if (at === r.from && !held.current) return; // still a tap
    held.current = true;
    const ids = rows.slice(Math.min(at, r.from), Math.max(at, r.from) + 1).filter((r) => !isLocked(r)).flatMap((r) => withGroups(doc.elements, idsOf(r)));
    const next = r.on ? [...new Set([...r.base, ...ids])] : r.base.filter((id) => !ids.includes(id));
    // One always stays: without any, the ticks would go from under the finger.
    if (next.length && next.join() !== picked.join()) pick(next);
  };
  const endRun = () => {
    run.current = null;
    forget();
  };
  /** The click comes right after the finger lifts, if it comes at all: a later one is a new tap. */
  const forget = () => window.setTimeout(() => (held.current = false), 50);
  /** A click, unless it only ends a hold or a slide. */
  const tap = (then: () => void) => {
    if (!held.current) then();
    held.current = false;
  };

  const close = () => {
    const inside = !!document.activeElement?.closest(".ly-panel");
    setLayersSlide(null);
    if (inside) requestAnimationFrame(() => document.querySelector<HTMLElement>(".layers-btn")?.focus());
  };

  return (
    <DropUp title="Layers" onClose={close} fixed className="ly-panel" style={{ bottom }}>
      {rows.length === 0 ? (
        <p className="ly-empty">Nothing on this slide yet.</p>
      ) : (
        <ol className={rows.some((r) => r.kind === "group") ? "ly ly-tree" : "ly"} ref={list} aria-label={`Slide ${slide + 1}, front first`}>
          {rows.map((row, i) => {
            const name = nameOf(row);
            const group = row.kind === "group" ? row.group : null;
            const [first] = idsOf(row);
            const locked = isLocked(row);
            const open = !!group && (group === entered || opened.includes(group));
            const place = `${name}, ${i + 1} of ${rows.length}`;
            const ticked = picked.includes(first);
            const chosen = row.id === chosenId;
            const movable = !picking && !locked && (row.kind === "group" || canReorder(row.el, mode));
            return (
              <li key={row.id} data-id={row.id} aria-current={chosen || undefined} data-inside={(row.kind === "item" && row.inside) || undefined}>
                {group && (
                  <button className="ly-btn ly-open" aria-expanded={open} aria-label={`Items of ${place}`} title={open ? "Close the group" : "Open the group"} onClick={() => toggleGroup(group, !open)}>
                    <ChevronRight size={20} aria-hidden />
                  </button>
                )}
                {picking && !locked && (
                  <button
                    className="ly-tick"
                    role="checkbox"
                    aria-checked={ticked}
                    aria-label={`Select ${place}`}
                    onPointerDown={(e) => startRun(e, i)}
                    onPointerMove={moveRun}
                    onPointerUp={endRun}
                    onPointerCancel={endRun}
                    onClick={() => tap(() => togglePick(first))}
                  >
                    <span><Check size={14} strokeWidth={3.5} aria-hidden /></span>
                  </button>
                )}
                {picking && locked && <span className="ly-tick" />}
                <button
                  className="ly-row"
                  aria-label={locked ? `${place}, locked` : place}
                  aria-pressed={picking ? ticked : chosen}
                  aria-disabled={(picking && locked) || undefined}
                  onPointerDown={(e) => startHold(e, row, locked)}
                  onPointerMove={moveHold}
                  onPointerUp={() => { dropHold(); forget(); }}
                  onPointerCancel={() => { dropHold(); forget(); }}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={(e) => tap(() => {
                    if (picking || e.shiftKey) {
                      if (locked) return;
                      if (picking) togglePick(first);
                      else pick([...picked, ...(selectedId ? [selectedId] : []), first]);
                      return;
                    }
                    if (group) selectGroup(group);
                    else select(first);
                    show(first);
                  })}
                >
                  {row.kind === "group"
                    ? <span className="ly-pic ly-group"><Group size={22} aria-hidden /></span>
                    : <LayerPic el={row.el} fill={fills[row.id]} background={doc.background} slide={slide} />}
                  <span className="ly-name" dir="auto">{name}</span>
                </button>
                {movable && chosen && (
                  <>
                    <button className="ly-btn" aria-label="Move forward" aria-disabled={i === 0} onClick={(e) => step(row, -1, e.currentTarget)}>
                      <ChevronUp size={20} aria-hidden />
                    </button>
                    <button className="ly-btn" aria-label="Move back" aria-disabled={i === rows.length - 1} onClick={(e) => step(row, 1, e.currentTarget)}>
                      <ChevronDown size={20} aria-hidden />
                    </button>
                  </>
                )}
                {locked && (
                  <button className="ly-btn ly-lock" aria-label={`Unlock ${place}`} title="Unlock" onClick={() => setLocked([first], false)}>
                    <Lock size={19} aria-hidden />
                  </button>
                )}
                {movable && (
                  <button
                    className="ly-btn ly-grip"
                    aria-label={`Reorder ${place}. Use the up and down arrow keys.`}
                    onPointerDown={(e) => grab(e, row)}
                    onPointerMove={dragging}
                    onPointerUp={(e) => release(e, true)}
                    onPointerCancel={(e) => release(e, false)}
                    onLostPointerCapture={(e) => release(e, false)}
                    onKeyDown={(e) => {
                      const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                      if (!by) return;
                      e.preventDefault();
                      step(row, by, e.currentTarget);
                    }}
                  >
                    <GripVertical size={20} aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <p className="xp-sr" role="status">{said}</p>
    </DropUp>
  );
}
