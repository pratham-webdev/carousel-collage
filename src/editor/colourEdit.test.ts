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

describe("a project's own colours", () => {
  const open = (id: string, colours?: string[]) => s().loadProject({ ...s().toProject(), id, colours });

  it("go newest first, once each, twelve at most, and are saved with the project", () => {
    open("a");
    for (const c of ["#B3475D", "#2f4a3c", "#b3475d"]) s().addColour(c);
    expect(s().toProject().colours).toEqual(["#b3475d", "#2f4a3c"]);
    for (let i = 10; i < 30; i++) s().addColour(`#0000${i}`);
    expect(s().meta.colours).toHaveLength(12);
    expect(s().meta.colours?.[0]).toBe("#000029");
  });

  it("don't follow you to another project", () => {
    open("a", ["#b3475d"]);
    open("b");
    expect(s().meta.colours).toBeUndefined();
  });

  it("added after a visit to the picker, leave that visit one undo step", () => {
    open("a");
    paint("#111111");
    const before = steps();
    const visit = {};
    beginLiveEdit(visit);
    paint("#222222");
    paint("#b3475d");
    endLiveEdit(visit);
    s().addColour("#b3475d");
    expect(steps()).toBe(before + 1);
    undo();
    expect(s().doc.background).toEqual({ type: "solid", color: "#111111" });
    expect(s().meta.colours).toEqual(["#b3475d"]);
  });
});
