import { beforeEach, describe, expect, it } from "vitest";
import { useEditorStore } from "../store/editorStore";
import { beginLiveEdit, cancelLiveEdit, endLiveEdit, undo } from "./liveEdit";

const s = () => useEditorStore.getState();
const steps = () => useEditorStore.temporal.getState().pastStates.length;
const paint = (color: string) => s().setBackground({ type: "solid", color });

describe("the colour picker's undo", () => {
  beforeEach(() => {
    endLiveEdit();
    paint("#111111");
    useEditorStore.temporal.getState().clear();
  });

  it("Cancel puts the old colour back and leaves nothing to undo", () => {
    const visit = {};
    const before = s().doc;
    beginLiveEdit(visit);
    paint("#222222");
    paint("#333333");
    cancelLiveEdit(visit);
    expect(s().doc).toBe(before);
    expect(steps()).toBe(0);
    paint("#444444");
    expect(steps()).toBe(1); // history is on again
  });

  it("Undo during a visit takes the whole visit back", () => {
    const visit = {};
    beginLiveEdit(visit);
    paint("#222222");
    paint("#333333");
    undo();
    expect(s().doc.background).toEqual({ type: "solid", color: "#111111" });
    cancelLiveEdit(visit); // already closed: nothing happens
    expect(s().doc.background).toEqual({ type: "solid", color: "#111111" });
  });
});
