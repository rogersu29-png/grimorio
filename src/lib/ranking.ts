import type { Card, Finish, Item, PriceRef, SyncState } from "./api";
import { priceFor, totalVariation, variation, type Variation } from "./cards";
import { daysBetween, moveSince, type Move, type Point } from "./value";

/** Mis copias de una edición y un acabado, con su precio y su cambio. */
export interface Line { card: Card; finish: Finish; copies: number; price: number | null; v: Variation | null }
/** Por debajo de esto, un céntimo ya parece una gran subida. */
export const MIN_PRICE = 0.5;

export function linesOf(items: Item[], refs: Map<string, PriceRef> | null): Line[] {
  const m = new Map<string, Line>();
  for (const i of items) {
    const k = `${i.card_id} ${i.finish}`, l = m.get(k);
    if (l) l.copies += i.quantity;
    else m.set(k, { card: i.card, finish: i.finish, copies: i.quantity, price: priceFor(i.card, i.finish), v: refs ? variation(i.card, i.finish, refs.get(i.card_id)) : null });
  }
  return [...m.values()];
}

/** Las que más suben o bajan, sin céntimos ni cambios que no se ven. */
export function movers(lines: Line[], dir: "up" | "down"): Line[] {
  const change = (l: Line) => l.v!.now / l.v!.prev - 1, s = dir === "up" ? 1 : -1;
  return lines.filter((l) => l.v && Math.max(l.v.now, l.v.prev) >= MIN_PRICE && s * (l.v.now - l.v.prev) > 0.0049).sort((a, b) => s * (change(b) - change(a)));
}
export const byPrice = (lines: Line[]) => lines.filter((l) => l.price).sort((a, b) => b.price! - a.price!);

/** El cambio de la última lectura con las cartas que tengo ahora. Si la víspera no se leyó, no hay dato. */
export function lastDayMove(v: Variation | null, sync: SyncState | null): Move | null {
  return v && sync?.prices_day && daysBetween(v.since, sync.prices_day) === 1 ? { pct: v.now / v.prev - 1, diff: v.now - v.prev, flow: 0 } : null;
}
export const collectionMoves = (items: Item[], refs: Map<string, PriceRef>, valuation: Point[], sync: SyncState | null) => [
  { name: "Día", move: lastDayMove(totalVariation(items, refs), sync) }, { name: "Semana", move: moveSince(valuation, 7) }, { name: "Mes", move: moveSince(valuation, 30) }
];

export interface SetTally { own: number; dup: number; spare: number; cost: number; unpriced: number }
/** Cuántas tengo de una expansión, cuántas repito y cuánto cuestan las que faltan. */
export function tallySet(cards: Card[], copies: (id: string) => number): SetTally {
  const t: SetTally = { own: 0, dup: 0, spare: 0, cost: 0, unpriced: 0 };
  for (const c of cards) {
    const n = copies(c.id);
    if (n > 0) t.own++;
    else if (c.eur_min === null) t.unpriced++;
    else t.cost += c.eur_min;
    if (n > 1) { t.dup++; t.spare += n - 1; }
  }
  return t;
}
