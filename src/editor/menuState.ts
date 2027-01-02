export type Menu = "shape" | "background" | "colour" | "style" | "font" | "more" | "crop" | "film" | "slides" | "settings" | "align" | "photo" | null;

/** The open menu, the selection it was opened for, and whether it shows the colour picker. */
export type MenuOpen = { menu: Menu; for: string | null; picker: boolean };

export const CLOSED: MenuOpen = { menu: null, for: null, picker: false };

/** A tool opens its menu; pressed again it steps back from the picker, or closes it. */
export function pressTool(state: MenuOpen, menu: Menu, selected: string | null): MenuOpen {
  if (menu !== state.menu || selected !== state.for) return { menu, for: selected, picker: false };
  return state.picker ? { ...state, picker: false } : CLOSED;
}

/** A menu belongs to the selection it was opened for, and goes with it. */
export function followSelection(state: MenuOpen, selected: string | null): MenuOpen {
  return state.menu && state.for !== selected ? CLOSED : state;
}
