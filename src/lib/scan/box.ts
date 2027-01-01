// Varias cartas en una foto: cuáles tiene el usuario y cuánto cuestan las que le faltan. Sin cámara, ni red, ni pantalla.

/** Lo que hace falta de una versión para saber si se tiene y cuánto cuesta. */
export interface Priced { id: string; oracle_id: string | null; eur: number | null; eur_min: number | null }
/** Una carta de la caja: la versión, si se sabe, o las que puede ser. */
export interface Offer<C extends Priced> { card: C | null; options: C[] }

export type Standing = "missing" | "other" | "have";
/** Lo que tiene el usuario: copias de una versión y copias de una carta en cualquier edición, por su identificador o por cómo empieza. */
export interface Mine { copies: (id: string) => number; cards: (oracle: string) => number }
/** Solo hace falta el principio del identificador de cada carta: es lo que sabe el escáner sin conexión. */
export const START = 8;
/**
 * missing: no hay ninguna copia de esa carta. other: hay, pero de otra edición. have: hay de esa versión.
 * Si no se sabe la versión, basta con tener una de las posibles para no darla por perdida.
 */
export function standing<C extends Priced>({ card, options }: Offer<C>, mine: Mine): { kind: Standing; copies: number } {
  const versions = card ? [card] : options;
  return stand(versions.map((c) => c.id), versions.flatMap((c) => c.oracle_id?.slice(0, START) ?? []), mine);
}
/** Lo mismo, solo con los identificadores que da el escáner: no necesita conexión. */
export function stand(ids: string[], oracles: string[], { copies, cards }: Mine): { kind: Standing; copies: number } {
  const n = ids.reduce((t, i) => t + copies(i), 0);
  if (n) return { kind: "have", copies: n };
  const any = [...new Set(oracles)].reduce((t, o) => t + cards(o), 0);
  return any ? { kind: "other", copies: any } : { kind: "missing", copies: 0 };
}
/** ¿Cuenta como que la tiene? «strict»: solo si es de la misma edición. */
export const owned = (k: Standing, strict: boolean) => k === "have" || (k === "other" && !strict);

/** Precio de una copia normal o, si no existe, de la más barata que haya. Con varias versiones posibles, de la más barata a la más cara. */
export function priceRange<C extends Priced>({ card, options }: Offer<C>): { from: number; to: number } | null {
  const all = (card ? [card] : options).flatMap((c) => c.eur ?? c.eur_min ?? []);
  return all.length ? { from: Math.min(...all), to: Math.max(...all) } : null;
}
/** Suma de una lista. «open»: hay alguna sin versión segura y el total es «desde». «blank»: cuántas no tienen precio. */
export function totalOf<C extends Priced>(l: Offer<C>[]): { sum: number; open: boolean; blank: number } {
  const p = l.map(priceRange);
  return { sum: p.reduce((n, x) => n + (x?.from ?? 0), 0), open: p.some((x) => !!x && x.to > x.from), blank: p.filter((x) => !x).length };
}
