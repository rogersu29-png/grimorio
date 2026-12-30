import type { Card, Finish, Item } from "./api";

/** Cambios que se pueden hacer sin conexión: sumar y quitar copias, en la colección y en los mazos. */
export type Op = "change_quantity" | "change_item" | "set_deck_card";
/** Un cambio hecho aquí que el servidor todavía no ha confirmado. La clave no cambia nunca: enviarlo dos veces no lo aplica dos veces. */
export interface Entry { key: string; n: number; at: string; op: Op; p: Record<string, string | number>; card: Card; /** Envíos sin respuesta. Con alguno, puede que ya esté guardado. */ tries: number; /** Se hizo sin conexión. */ off: boolean; /** Primer envío sin respuesta. Reintentar no lo cambia: el servidor cuenta los 30 días desde que lo aplicó. Vacío si se sabe que no se guardó. */ sent?: string; /** El servidor falla justo con este cambio (error 500): por qué y a partir de cuándo se vuelve a probar. */ why?: string; after?: string }
/** Un cambio que el servidor ha rechazado, con el motivo. */
export interface Refused { key: string; at: string; card: Card; delta: number; why: string }

/** El servidor recuerda 30 días lo que ya ha aplicado. Pasado ese tiempo, repetir un envío sin respuesta podría contarlo dos veces. */
export const tooLate = (e: Entry) => e.tries > 0 && !!e.sent && Date.now() - Date.parse(e.sent) > 25 * 86_400_000;

/** Fallos seguidos con un mismo cambio antes de decir que el problema es ese cambio y no el servidor entero. */
export const TELL = 3;
export const isBroken = (e: Entry) => !!e.why && e.tries >= TELL;
/** Lo que tiene que ir en orden: los cambios de una misma carta o de un mismo mazo. Los demás no dependen unos de otros. */
export const lane = (e: Entry) => (e.op === "set_deck_card" ? `mazo ${e.p.deck}` : `carta ${e.card.id}`);
/** Cuándo volver a probar un cambio con el que falla el servidor: 15 segundos, 30, un minuto… hasta diez. Al abrir la app o volver a ella se prueba enseguida. */
export const nextTry = (tries: number) => new Date(Date.now() + Math.min(600_000, 15_000 * 2 ** Math.max(0, tries - 1))).toISOString();

// Cada cambio va en su propia casilla: dos pestañas abiertas no se pisan. Y por cuenta: nadie ve ni envía los de otra.
const HOLD = "grimorio_pendiente_", NO = "grimorio_rechazado_";
const all = <T extends { key: string }>(prefix: string): T[] => {
  const out: T[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(prefix)) try { out.push(JSON.parse(localStorage.getItem(k)!) as T); } catch { /* Una casilla rota no impide leer las demás. */ }
  }
  return out;
};
const put = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export const openEntries = (user: string) => all<Entry>(`${HOLD}${user}_`).sort((a, b) => a.at.localeCompare(b.at) || a.n - b.n);
/** Devuelve si ha quedado escrito en el dispositivo. */
export const holdEntry = (user: string, e: Entry) => put(`${HOLD}${user}_${e.key}`, e);
export const dropEntry = (user: string, key: string) => localStorage.removeItem(`${HOLD}${user}_${key}`);
export const openRefused = (user: string) => all<Refused>(`${NO}${user}_`).sort((a, b) => b.at.localeCompare(a.at));
export const holdRefused = (user: string, r: Refused) => put(`${NO}${user}_${r.key}`, r);
export const dropRefused = (user: string, key: string) => localStorage.removeItem(`${NO}${user}_${key}`);
export function forgetOutbox(user: string) {
  for (const k of Object.keys(localStorage)) if (k.startsWith(`${HOLD}${user}_`) || k.startsWith(`${NO}${user}_`)) localStorage.removeItem(k);
}

/** Cambios que esperan en este dispositivo, de cualquier cuenta. Solo cuántos: de quién y cuáles no se enseña. */
export const heldHere = () => Object.keys(localStorage).filter((k) => k.startsWith(HOLD)).length;

/** Las líneas que aún no existen en el servidor no tienen número propio. */
export const isNew = (i: Pick<Item, "id">) => i.id.startsWith("nueva-");
const plain = (i: Item) => i.purchase_price === null && !i.location && !i.notes;
/** Las mismas reglas que change_quantity en la base de datos: se suma a la línea sin datos y se quita primero de ella. */
function sum(items: Item[], card: Card, delta: number, finish: Finish, language: string, condition: string, at: string): Item[] {
  const same = (i: Item) => i.card_id === card.id && i.finish === finish && i.language === language && i.condition === condition;
  if (delta > 0) {
    const line = items.find((i) => same(i) && plain(i));
    if (line) return items.map((i) => (i === line ? { ...i, quantity: i.quantity + delta } : i));
    return [...items, { id: `nueva-${card.id}-${finish}-${language}-${condition}`, card_id: card.id, quantity: delta, finish, language, condition, purchase_price: null, location: null, notes: null, created_at: at, card }];
  }
  let left = -delta;
  const after = new Map<string, number>();
  for (const i of items.filter(same).sort((a, b) => Number(plain(b)) - Number(plain(a)) || b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id))) {
    if (!left) break;
    const k = Math.min(left, i.quantity);
    left -= k;
    after.set(i.id, i.quantity - k);
  }
  return items.flatMap((i) => { const n = after.get(i.id); return n === undefined ? [i] : n > 0 ? [{ ...i, quantity: n }] : []; });
}
/** La colección como quedará cuando se guarde lo pendiente. */
export function withPending(items: Item[], entries: Entry[]): Item[] {
  let out = items;
  for (const { op, p, card, at } of entries) {
    if (op === "change_quantity") out = sum(out, card, Number(p.delta), p.finish as Finish, String(p.language), String(p.condition), at);
    if (op === "change_item") out = out.flatMap((i) => (i.id !== p.item ? [i] : i.quantity + Number(p.delta) > 0 ? [{ ...i, quantity: i.quantity + Number(p.delta) }] : []));
  }
  return out;
}
