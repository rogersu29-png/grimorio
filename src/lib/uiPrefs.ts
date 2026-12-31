export const PALETTES = [
  // Sigue al sistema: Claro u Obsidiana y oro.
  { id: "auto", name: "Como el móvil", colors: ["#0c0f14", "#e4e4e7", "#fafafa"], bar: "#0c0f14" },
  { id: "tinta", name: "Obsidiana y oro", colors: ["#0c0f14", "#1b212c", "#d4af37"], bar: "#0c0f14" },
  { id: "negro", name: "Negro puro", colors: ["#000000", "#1a1a1e", "#d4af37"], bar: "#000000" },
  { id: "medianoche", name: "Medianoche", colors: ["#020617", "#1e293b", "#7dd3fc"], bar: "#020617" },
  { id: "esmeralda", name: "Esmeralda", colors: ["#0c0f14", "#1b212c", "#34d399"], bar: "#0c0f14" },
  { id: "claro", name: "Claro", colors: ["#fafafa", "#e4e4e7", "#8a5a00"], bar: "#fafafa" }
] as const;
export type Palette = (typeof PALETTES)[number]["id"];
export type ViewMode = "grid" | "list";
export type CardSize = "s" | "m" | "l";
export interface UiPrefs {
  theme: Palette;
  view: ViewMode;
  /** Tamaño de las cartas en las cuadrículas y qué datos van debajo. */
  cardSize: CardSize;
  showName: boolean;
  showPrice: boolean;
  showCopies: boolean;
  /** Tapa lo que valen las cosas del usuario. Los precios de mercado se siguen viendo. */
  hideAmounts: boolean;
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
  /** Da por hecho que hay tierras básicas de sobra. */
  basics: boolean;
  /** Apertura y demás movimiento. */
  effects: boolean;
}

const KEY = "grimorio_ui_prefs_v2";
const DEFAULTS: UiPrefs = { theme: "tinta", view: "grid", cardSize: "l", showName: true, showPrice: true, showCopies: true, hideAmounts: false, language: "es", baseOnly: true, copies: "group", marketView: "list", deckView: "visual", basics: true, effects: true };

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
const systemLight = window.matchMedia("(prefers-color-scheme: light)");
/** La paleta que se ve: «Como el móvil» es una de las otras según el sistema. */
export const paletteOf = (theme: Palette): Exclude<Palette, "auto"> => (theme === "auto" ? (systemLight.matches ? "claro" : "tinta") : theme);
export function applyPrefs(p: UiPrefs): void {
  const theme = paletteOf(p.theme);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PALETTES.find((x) => x.id === theme)!.bar);
  document.documentElement.dataset.effects = p.effects ? "on" : "off";
}
// Si el móvil pasa de claro a oscuro con la app abierta, la app cambia con él.
systemLight.addEventListener("change", () => applyPrefs(loadUiPrefs()));
