import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../storage/db";
import { blankProject, createProject, deleteProject, getProject, photoIdsIn, saveProject } from "../storage/projects";
import { getDraft, startDraft } from "../storage/drafts";
import { useEditorStore } from "../store/editorStore";
import { openProject, placePhoto, setAutosavedProject, type Chooser } from "./openProject";

const blank = () => blankProject({ slideCount: 3, aspect: "4:5", background: { type: "solid", color: "#ffffff" } });
const photo = (id: string) => ({ id, width: 400, height: 300 });
const frame = { kind: "photoFrame" as const, id: "frame", shape: "rect" as const, box: { x: 0, y: 0, w: 400, h: 300, rotation: 0 } };
const open = (id: string) => openProject(id, new AbortController().signal);
const saved = async (id: string) => [...photoIdsIn((await getProject(id))!)];

beforeEach(async () => {
  await db.projects.clear();
  setAutosavedProject(null);
});

describe("placing imported photos", () => {
  it("puts them in the project they were picked for, not the one open now", async () => {
    const [a, b] = [blank(), blank()];
    a.doc.elements = [frame];
    await createProject(a);
    await createProject(b);
    await open(a.id);
    await open(b.id);
    setAutosavedProject(b.id);
    await placePhoto(a.id, photo("p1"));
    await placePhoto(a.id, photo("p2"), { frameId: "frame" });
    expect(await saved(a.id)).toEqual(["p2", "p1"]);
    expect([...photoIdsIn(useEditorStore.getState().toProject())]).toEqual([]);
  });

  it.each(["open", "closed"])("asks where a photo goes only once it is ready, so one added meanwhile stays (%s)", async (state) => {
    const [a, b] = [blank(), blank()];
    a.doc.elements = [frame, { ...frame, id: "next" }];
    await createProject(a);
    await createProject(b);
    await open(a.id);
    if (state === "closed") await open(b.id);
    const nextEmpty: Chooser = ({ fills }) => ({ frameId: ["frame", "next"].find((id) => !fills[id])! });
    await Promise.all([placePhoto(a.id, photo("by hand"), { frameId: "frame" }), placePhoto(a.id, photo("batch"), nextEmpty)]);
    const fills = state === "open" ? useEditorStore.getState().fills : (await getProject(a.id))!.fills;
    expect([fills.frame.blobId, fills.next.blobId]).toEqual(["by hand", "batch"]);
  });

  it("saves them when the project was just closed", async () => {
    const a = blank();
    await createProject(a);
    await open(a.id);
    await placePhoto(a.id, photo("p1"));
    expect(await saved(a.id)).toEqual(["p1"]);
  });

  it("keeps a photo that arrives while the project is being reopened", async () => {
    const [a, b] = [blank(), blank()];
    await createProject(a);
    await createProject(b);
    await open(b.id);
    await Promise.all([open(a.id), placePhoto(a.id, photo("p1")), open(a.id), placePhoto(a.id, photo("p2"))]);
    expect([...photoIdsIn(useEditorStore.getState().toProject())]).toEqual(["p1", "p2"]);
    expect(await saved(a.id)).toEqual(["p1", "p2"]);
  });

  it.each(["open", "closed"])("drops a photo for something that is gone, and doesn't keep it (%s)", async (state) => {
    const [a, b] = [blank(), blank()];
    await createProject(a);
    await createProject(b);
    await open(a.id);
    if (state === "closed") await open(b.id);
    await db.photos.put({ id: "p1" } as never);
    const history = useEditorStore.temporal.getState().pastStates.length;
    expect(await placePhoto(a.id, photo("p1"), { frameId: "gone" })).toBeNull();
    expect(await db.photos.get("p1")).toBeUndefined();
    expect(await saved(a.id)).toEqual([]);
    expect(useEditorStore.temporal.getState().pastStates).toHaveLength(history);
  });

  it("doesn't bring back a deleted project", async () => {
    const a = blank();
    await createProject(a);
    await open(a.id);
    await deleteProject(a.id);
    await placePhoto(a.id, photo("p1"));
    expect(await getProject(a.id)).toBeUndefined();
  });
});

describe("photos picked together", () => {
  const history = () => useEditorStore.temporal.getState();
  const shown = () => useEditorStore.getState().doc.elements.length;

  it("are one undo step", async () => {
    const a = blank();
    await createProject(a);
    await open(a.id);
    const batch = {};
    for (const id of ["p1", "p2", "p3"]) await placePhoto(a.id, photo(id), {}, batch);
    expect(shown()).toBe(3);
    history().undo();
    expect(shown()).toBe(0);
    history().redo();
    expect(shown()).toBe(3);
  });

  it("don't swallow an edit made in between", async () => {
    const a = blank();
    await createProject(a);
    await open(a.id);
    const batch = {};
    await placePhoto(a.id, photo("p1"), {}, batch);
    useEditorStore.getState().setBackground({ type: "solid", color: "#123456" });
    await placePhoto(a.id, photo("p2"), {}, batch);
    history().undo();
    expect(shown()).toBe(1);
    expect(useEditorStore.getState().doc.background).toEqual({ type: "solid", color: "#123456" });
  });
});

describe("new projects", () => {
  it("open without being saved until they change", async () => {
    const a = blank();
    startDraft(a);
    expect(await open(a.id)).toBe(true);
    expect(await getProject(a.id)).toBeUndefined();
    await saveProject(useEditorStore.getState().toProject());
    expect(getDraft(a.id)).toBeNull();
    await deleteProject(a.id);
    expect(await open(a.id)).toBe(false); // a deleted project doesn't come back as a draft
  });

  it("are kept when their first photo arrives after they are closed", async () => {
    const [a, b] = [blank(), blank()];
    startDraft(a);
    await open(a.id);
    await createProject(b);
    await open(b.id);
    await placePhoto(a.id, photo("p1"));
    expect(await saved(a.id)).toEqual(["p1"]);
  });
});
