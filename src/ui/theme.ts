import { useSyncExternalStore } from "react";

/** "system" follows the phone's light or dark setting. */
export type ThemeChoice = "system" | "light" | "dark";

const KEY = "theme";
const listeners = new Set<() => void>();
/** Browser bar colours, matching --surface in styles.css. */
const BAR = { light: "#ffffff", dark: "#22252b" } as const;

export function getTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

const darkQuery = () => window.matchMedia?.("(prefers-color-scheme: dark)");

/** The look actually showing now. */
export function resolvedTheme(choice = getTheme()): "light" | "dark" {
  if (choice !== "system") return choice;
  return darkQuery()?.matches ? "dark" : "light";
}

/** Put the choice on <html> (styles.css reads data-theme) and tint the browser bar. */
export function applyTheme(choice = getTheme()) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = BAR[resolvedTheme(choice)];
}

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // private mode: the choice lasts until reload
  }
  applyTheme(choice);
  listeners.forEach((l) => l());
}

export function initTheme() {
  applyTheme();
  darkQuery()?.addEventListener("change", () => {
    if (getTheme() === "system") applyTheme("system");
    listeners.forEach((l) => l());
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useTheme(): ThemeChoice {
  return useSyncExternalStore(subscribe, getTheme, () => "system");
}
