export const PALETTES = [
  { id: "tinta", name: "Pizarra y oro", colors: ["#0f1115", "#20242d", "#d4af37"], bar: "#0f1115" },
  { id: "medianoche", name: "Medianoche", colors: ["#020617", "#1e293b", "#7dd3fc"], bar: "#020617" },
  { id: "esmeralda", name: "Esmeralda", colors: ["#0f1115", "#20242d", "#34d399"], bar: "#0f1115" },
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
  /** Las repetidas, juntas o una fila por copia. */
  copies: "group" | "single";
  /** Cómo se ven los resultados de Mercado. */
  marketView: ViewMode;
  /** Cómo se ven los mazos. */
  deckView: "visual" | "list";
  /** Cómo se ve la lista de mazos. */
  decksView: "visual" | "list";
  /** Da por hecho que hay tierras básicas de sobra. */
  basics: boolean;
  /** Al probar un mazo: jugadores en Commander y en los demás formatos, quién sale y cómo se ven las cartas. */
  playersCommander: 2 | 4;
  players: 2 | 4;
  playFirst: boolean;
  playView: "visual" | "list";
  /** Apertura y demás movimiento. */
  effects: boolean;
}

const KEY = "grimorio_ui_prefs_v2";
const DEFAULTS: UiPrefs = { theme: "tinta", view: "grid", language: "es", baseOnly: true, copies: "group", marketView: "list", deckView: "visual", decksView: "visual", basics: true, playersCommander: 4, players: 2, playFirst: true, playView: "visual", effects: true };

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
