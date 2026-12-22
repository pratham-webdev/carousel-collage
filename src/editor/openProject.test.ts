import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../storage/db";
import { blankProject, createProject, deleteProject, getProject, photoIdsIn } from "../storage/projects";
import { useEditorStore } from "../store/editorStore";
import { openProject, placePhoto, setAutosavedProject } from "./openProject";

const blank = () => blankProject({ slideCount: 3, aspect: "4:5", background: { type: "solid", color: "#ffffff" } });
const photo = (id: string) => ({ id, width: 400, height: 300 });
const open = (id: string) => openProject(id, new AbortController().signal);
const saved = async (id: string) => [...photoIdsIn((await getProject(id))!)];

beforeEach(async () => {
  await db.projects.clear();
  setAutosavedProject(null);
});

describe("placing imported photos", () => {
  it("puts them in the project they were picked for, not the one open now", async () => {
    const [a, b] = [blank(), blank()];
    await createProject(a);
    await createProject(b);
    await open(a.id);
    await open(b.id);
    setAutosavedProject(b.id);
    await placePhoto(a.id, photo("p1"), null);
    await placePhoto(a.id, photo("p2"), "frame");
    expect(await saved(a.id)).toEqual(["p2", "p1"]);
    expect([...photoIdsIn(useEditorStore.getState().toProject())]).toEqual([]);
  });

  it("saves them when the project was just closed", async () => {
    const a = blank();
    await createProject(a);
    await open(a.id);
    await placePhoto(a.id, photo("p1"), null);
    expect(await saved(a.id)).toEqual(["p1"]);
  });

  it("keeps a photo that arrives while the project is being reopened", async () => {
    const [a, b] = [blank(), blank()];
    await createProject(a);
    await createProject(b);
    await open(b.id);
    await Promise.all([open(a.id), placePhoto(a.id, photo("p1"), null), open(a.id), placePhoto(a.id, photo("p2"), null)]);
    expect([...photoIdsIn(useEditorStore.getState().toProject())]).toEqual(["p1", "p2"]);
    expect(await saved(a.id)).toEqual(["p1", "p2"]);
  });

  it("doesn't bring back a deleted project", async () => {
    const a = blank();
    await createProject(a);
    await open(a.id);
    await deleteProject(a.id);
    await placePhoto(a.id, photo("p1"), null);
    expect(await getProject(a.id)).toBeUndefined();
  });
});
