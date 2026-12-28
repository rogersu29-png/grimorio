export const PALETTES = [
  { id: "tinta", name: "Tinta y oro", colors: ["#09090b", "#27272a", "#d9ae52"], bar: "#09090b" },
  { id: "medianoche", name: "Medianoche", colors: ["#020617", "#1e293b", "#7dd3fc"], bar: "#020617" },
  { id: "esmeralda", name: "Esmeralda", colors: ["#09090b", "#27272a", "#34d399"], bar: "#09090b" },
  { id: "claro", name: "Claro", colors: ["#fafafa", "#e4e4e7", "#8a5a00"], bar: "#fafafa" }
] as const;
export type Palette = (typeof PALETTES)[number]["id"];
export type ViewMode = "grid" | "list";
export interface UiPrefs {
  theme: Palette;
  view: ViewMode;
  /** Idioma en el que se muestran y se añaden las cartas cuando existe. */
  language: "es" | "en";
  /** true: solo la colección principal; false: también versiones alternativas. */
  baseOnly: boolean;
  /** Apertura, paso entre salas y demás movimiento. */
  effects: boolean;
}

const KEY = "grimorio_ui_prefs_v2";
const DEFAULTS: UiPrefs = { theme: "tinta", view: "grid", language: "es", baseOnly: true, effects: true };

export function loadUiPrefs(): UiPrefs {
  try {
    const saved = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<UiPrefs>) };
    // Las paletas antiguas ya no existen: se pasa a la principal.
    return PALETTES.some((p) => p.id === saved.theme) ? saved : { ...saved, theme: DEFAULTS.theme };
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
export function applyPrefs(p: UiPrefs): void {
  document.documentElement.dataset.theme = p.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PALETTES.find((x) => x.id === p.theme)!.bar);
  document.documentElement.dataset.effects = p.effects ? "on" : "off";
}
