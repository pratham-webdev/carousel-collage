import { useEditorStore } from "../store/editorStore";

/** The words the open project's template came with, by element id. */
let original: { projectId: string; text: Map<string, string> } | null = null;

export async function loadTemplateText(): Promise<void> {
  const { id, templateId } = useEditorStore.getState().meta;
  if (original?.projectId === id) return;
  original = null;
  if (!templateId) return;
  const { findTemplate } = await import("../storage/templates");
  const template = await findTemplate(templateId).catch(() => null);
  if (!template || useEditorStore.getState().meta.id !== id) return;
  original = { projectId: id, text: new Map(template.elements.flatMap((e) => (e.kind === "text" ? [[e.id, e.text]] : []))) };
}

/** Still the sample words, so typing should replace them. */
export function isSampleText(id: string, text: string): boolean {
  if (text === "Your text") return true;
  return original?.projectId === useEditorStore.getState().meta.id && original.text.get(id) === text;
}
