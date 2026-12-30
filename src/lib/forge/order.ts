// Lo que se ha pedido y lo que ha salido. Lo pedido se recuerda en el dispositivo; el resultado, hasta cerrar la app.
import type { Improved, Lead, Made, Ready, Understood, Wish } from "./types";

export type Mode = "mine" | "want" | "shop";
export interface Order {
  mode: Mode; notes: string; /** Nombre en inglés. */ lead: string | null; colors: string[]; themes: string[]; style: string;
  /** Tal como se escriben. */ spend: string; max: string; changes: string; /** Nivel de mesa, del 1 al 10. Vacío: el que salga. */ level: string; avoid: string[]; precon: string;
}
export const EMPTY: Order = { mode: "mine", notes: "", lead: null, colors: [], themes: [], style: "equilibrado", spend: "", max: "", changes: "10", level: "", avoid: [], precon: "" };
const KEY = "grimorio_crear";
/** Si nunca se ha pedido nada en este dispositivo. */
export function firstOrder() { try { return !localStorage.getItem(KEY); } catch { return true; } }
export function readOrder(): Order { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Order> }; } catch { return EMPTY; } }
export function keepOrder(o: Order) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* sin sitio no pasa nada */ } }

/** Lo que se afina sobre un resultado: cartas que no se quieren, que se quedan o que tienen que entrar. */
export interface Tweak { no: number[]; keep: number[]; add: number[]; seed: number }
export const NO_TWEAK: Tweak = { no: [], keep: [], add: [], seed: 7 };
export const session: { leads: Lead[] | null; result: Made | Improved | null; tweak: Tweak; /** El mazo en el que se guardó. */ saved: string | null } = { leads: null, result: null, tweak: NO_TWEAK, saved: null };

/** «12,50» → 1250. Vacío o sin sentido: sin límite. */
export function cents(s: string): number | null {
  const n = Number(s.replace(",", ".").replace(/[^\d.]/g, ""));
  return s.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}
const union = <T,>(...l: T[][]) => [...new Set(l.flat())];
/** Junta lo marcado, lo escrito en palabras y lo afinado. */
export function wishOf(o: Order, u: Understood | null, t: Tweak): Wish {
  const free = o.mode === "shop" ? null : u, money = o.mode !== "mine";
  return {
    style: free?.style ?? o.style, themes: union(o.themes, free?.themes ?? []).slice(0, 4), budget: money ? cents(o.spend) ?? free?.budget ?? null : null, cardMax: money ? cents(o.max) ?? free?.cardMax ?? null : null,
    avoid: union(o.avoid.filter((x) => x !== "combos"), free?.avoid ?? []), noCombos: o.avoid.includes("combos") || !!free?.noCombos, onlyMine: o.mode === "mine", level: Number(o.level) || free?.level || null,
    no: union(t.no, free?.no ?? []), keep: union(t.keep, free?.keep ?? []), add: t.add, seed: t.seed
  };
}
/** Los colores pedidos, en el orden de siempre. null: cualquiera; vacío: incoloro. */
export const colorsOf = (o: Order, u: Understood | null) => (o.colors.length ? [..."WUBRG"].filter((c) => o.colors.includes(c)).join("") : u?.colors ?? null);
export const leadOf = (o: Order, r: Ready) => (o.lead ? r.leads.find((x) => x.n === o.lead) ?? null : null);
