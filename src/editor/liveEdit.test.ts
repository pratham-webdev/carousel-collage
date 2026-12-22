import { beforeEach, describe, expect, it } from "vitest";
import { blankProject } from "../storage/projects";
import { useEditorStore } from "../store/editorStore";
import { beginLiveEdit, endLiveEdit } from "./liveEdit";

const shape = { kind: "shape" as const, id: "s", shape: "rect" as const, box: { x: 0, y: 0, w: 100, h: 100, rotation: 0 }, fill: "#000000" };

beforeEach(() => {
  const p = blankProject({ slideCount: 1, aspect: "1:1", background: { type: "solid", color: "#ffffff" } });
  p.doc.elements.push(shape);
  useEditorStore.getState().loadProject(p);
});

describe("live edits", () => {
  it("records a whole drag as one undo step", () => {
    const st = useEditorStore.getState();
    beginLiveEdit();
    for (const c of ["#111111", "#222222", "#333333"]) st.updateElement("s", { fill: c });
    endLiveEdit();
    const fillOf = () => (useEditorStore.getState().doc.elements[0] as typeof shape).fill;
    expect(fillOf()).toBe("#333333");
    expect(useEditorStore.temporal.getState().pastStates.length).toBe(1);
    useEditorStore.temporal.getState().undo();
    expect(fillOf()).toBe("#000000");
  });

  it("never carries one project's edit into the next", () => {
    beginLiveEdit("picker");
    useEditorStore.getState().updateElement("s", { fill: "#123456" });
    const next = blankProject({ slideCount: 3, aspect: "4:5", background: { type: "solid", color: "#000000" } });
    useEditorStore.getState().loadProject(next);
    beginLiveEdit("slider");
    useEditorStore.getState().addSlide();
    endLiveEdit("slider");
    const history = useEditorStore.temporal.getState();
    expect(history.isTracking).toBe(true);
    expect(history.pastStates.length).toBe(1);
    history.undo();
    expect(useEditorStore.getState().doc).toBe(next.doc);
  });

  it("records nothing when the drag changed nothing", () => {
    beginLiveEdit();
    endLiveEdit();
    expect(useEditorStore.temporal.getState().pastStates.length).toBe(0);
  });
});
