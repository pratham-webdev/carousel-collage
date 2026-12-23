import type { Project } from "../model/types";

/**
 * A new project is a draft until its first change, so looking at a template
 * leaves nothing in the project list. The draft is kept for this tab only, to
 * survive a reload; saving the project replaces it.
 */
const KEY = "draft-project";
let memory: Project | null = null;

export function startDraft(project: Project): void {
  memory = project;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(project));
  } catch {
    // No storage: the draft lasts until the page is reloaded.
  }
}

export function getDraft(id: string): Project | null {
  if (memory?.id === id) return memory;
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Project | null;
    return stored?.id === id ? stored : null;
  } catch {
    return null;
  }
}

/** The draft of this tab, if there is one: its photos are still in use. */
export function currentDraft(): Project | null {
  if (memory) return memory;
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Project | null;
  } catch {
    return null;
  }
}

export function forgetDraft(id: string): void {
  if (!getDraft(id)) return;
  memory = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
