export type AccentTheme = "obsidian-brass" | "emerald-archive" | "slate-tome";
export type ViewMode = "grid" | "list";
export interface UiPrefs {
  theme: AccentTheme;
  view: ViewMode;
  /** Idioma en el que se muestran y se añaden las cartas cuando existe. */
  language: "es" | "en";
  /** true: solo la colección principal; false: también versiones alternativas. */
  baseOnly: boolean;
}

const KEY = "grimorio_ui_prefs_v2";
const DEFAULTS: UiPrefs = { theme: "obsidian-brass", view: "grid", language: "es", baseOnly: true };

export function loadUiPrefs(): UiPrefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<UiPrefs>) };
  } catch {
    return DEFAULTS;
  }
}
export function saveUiPrefs(p: UiPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Sin almacenamiento local: se usan los valores por defecto.
  }
}
export const applyThemeToDocument = (t: AccentTheme) => document.documentElement.setAttribute("data-theme", t);
