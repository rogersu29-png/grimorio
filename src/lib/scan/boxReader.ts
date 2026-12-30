import type { Card } from "../api";
import { toDataUrl } from "./camera";
import { GOOD, centre, findAll, overlap, sizeOf, type LookAt } from "./box";
import { matches, readPrinted, type ArtHit } from "./match";
import type { Quad } from "./geometry";
import { artCards, resolve, type Scanner, type Seen } from "./scanner";
import type { CardRead } from "./worker";

/** Una carta de la caja. sure: se sabe la versión; pick: se sabe la carta, no la edición; ask: se parece a varias; none: no se reconoce; wait: falta conexión. */
export interface BoxCard {
  id: string; art: string; photo: string; state: "sure" | "pick" | "ask" | "none" | "wait"; card: Card | null; options: Card[]; seen: Seen;
  /** Cuántas veces sale en las fotos. */ times: number;
}
/** Varios hilos buscando bordes solo si el móvil tiene núcleos y memoria de sobra. */
export function lanesHere(): number {
  const cores = navigator.hardwareConcurrency ?? 4, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  return memory < 4 ? 1 : cores >= 8 ? 3 : cores >= 6 ? 2 : 1;
}

/** Recorta un trozo de la foto. Lo que se sale queda transparente. */
const cut = (photo: ImageBitmap, x: number, y: number, w: number, h: number, long = Infinity) => {
  const W = Math.max(8, Math.round(w)), H = Math.max(8, Math.round(h)), k = Math.min(1, long / Math.max(W, H));
  return createImageBitmap(photo, Math.round(x), Math.round(y), W, H, k < 1 ? { resizeWidth: Math.round(W * k), resizeHeight: Math.round(H * k), resizeQuality: "medium" } : undefined);
};
/** El buscador de bordes trabaja a 640 puntos: con más no ve mejor. */
const lookIn = (s: Scanner, photo: ImageBitmap): LookAt => async (x, y, w, h) => {
  const piece = await cut(photo, x - w / 2, y - h / 2, w, h, 900), k = w / piece.width, { hint, score, photo: back } = await s.find(piece);
  back.close();
  return hint && { quad: hint.map(([a, b]) => [a * k + x - w / 2, b * k + y - h / 2]) as Quad, score };
};
/** Por debajo de este ancho, lo impreso abajo no se puede leer. */
const LEGIBLE = 330;
/** Desde M15 las cartas llevan impresos abajo la edición y el número. */
const PRINTED_SINCE = "2014-07-01";
/** Recorta una carta con un poco de margen y da sus esquinas dentro del recorte. */
async function cutCard(photo: ImageBitmap, q: Quad): Promise<[ImageBitmap, Quad]> {
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), m = sizeOf(q)[0] * 0.04, x = Math.round(Math.min(...xs) - m), y = Math.round(Math.min(...ys) - m);
  return [await cut(photo, x, y, Math.max(...xs) + m - x, Math.max(...ys) + m - y), q.map(([a, b]) => [a - x, b - y]) as Quad];
}
const sim = (r: { arts: ArtHit[] }, i = 0) => r.arts[i]?.sim ?? 0;
/** Aquí se decide una compra: ante la duda se pregunta. Es más estricto que con una foto de una sola carta. */
const firm = (r: { arts: ArtHit[] }) => sim(r) >= 0.66 || (sim(r) >= 0.5 && sim(r) - sim(r, 1) >= 0.13);
/** Ni parecido: ahí no hay ninguna carta que se conozca. */
const FAINT = 0.42;

export interface Read { quad: Quad; /** Su puesto en la foto, por filas. */ at: number; card: Omit<BoxCard, "id" | "times"> }
/** De una carta ya elegida a mano, con qué versiones comparte ilustración. */
export async function versionsOf(seen: Seen, card: Card): Promise<Card[]> {
  const art = seen.arts.find((a) => a.ids.includes(card.id));
  return art ? artCards([art]).then((l) => l.flat()).catch(() => [card]) : [card];
}
async function name(seen: Seen, sure: boolean, sets: Iterable<string>, set: string): Promise<Pick<BoxCard, "state" | "card" | "options">> {
  const v = await resolve(seen, sets, set);
  if (v.kind === "sure" && (sure || matches(v.card, seen.printed))) return { state: "sure", card: v.card, options: v.options };
  if (v.kind === "doubt" && v.why === "versions" && sure) return { state: "pick", card: null, options: v.options };
  // Una propuesta por ilustración: primero se dice qué carta es, y después la edición.
  const options = (await artCards(seen.arts.filter((a) => a.sim >= FAINT))).flatMap((l) => l.find((c) => !set || c.set_code === set) ?? []);
  return { state: options.length ? "ask" : "none", card: null, options };
}
/** Vuelve a consultar una carta que se vio sin conexión. */
export const again = (c: BoxCard, sets: Iterable<string>, set: string) => name(c.seen, firm({ arts: c.seen.arts }), sets, set);

type Sets = Map<string, { released_at: string | null }>;
/** Busca las cartas de la foto y dice cuál es cada una, según las va sabiendo. Devuelve cuántas hay. */
export async function readBox(s: Scanner, photo: ImageBitmap, sets: Sets, set: string, on: { found: (l: Quad[]) => void; read: (done: number, all: number, r: Read | null) => void }, stopped: () => boolean): Promise<number> {
  const look = lookIn(s, photo), arts = new Map<Quad, Promise<CardRead>>();
  let all = false;
  /** La ilustración de un sitio, una sola vez. */
  const artAt = (q: Quad) => {
    let r = arts.get(q);
    if (!r) { r = cutCard(photo, q).then(([piece, own]) => s.read(piece, own, all)); arts.set(q, r); r.catch(() => undefined); }
    return r;
  };
  const places = await findAll(photo.width, photo.height, async (...a) => (stopped() ? null : look(...a)), s.lanes, (l) => {
    on.found(l.map((x) => x.quad));
    // Las que se ven bien se van mirando mientras se buscan las demás.
    for (const x of l) if (x.score >= GOOD && !stopped()) void artAt(x.quad);
  });
  on.found(places.filter((p) => p.score > 0).map((p) => p.tries[0]));
  let done = 0, count = 0;
  const taken: Quad[] = [], asking: Promise<void>[] = [], unclear: { at: number; quad: Quad; score: number; read: CardRead }[] = [];
  const tell = (at: number, quad: Quad, r: CardRead) => {
    count++; taken.push(quad);
    // La consulta va por su lado: mientras vuelve, ya se está mirando la carta siguiente.
    asking.push((async () => {
      const small = sizeOf(quad)[0] < LEGIBLE, sure = firm(r), seen: Seen = { arts: r.arts, printed: readPrinted([]) }, picture = await toDataUrl(r.crop);
      const print = async () => { const [piece, own] = await cutCard(photo, quad); seen.printed = readPrinted(await s.print(piece, own)); };
      const ask = async (): Promise<Pick<BoxCard, "state" | "card" | "options">> => {
        if (!sure && !small) await print();
        const known = await name(seen, sure, sets.keys(), set);
        // Leer lo impreso solo sirve si alguna de las versiones lo lleva.
        if (known.state !== "pick" || small || !known.options.some((c) => (sets.get(c.set_code)?.released_at ?? PRINTED_SINCE) >= PRINTED_SINCE)) return known;
        await print();
        return name(seen, sure, sets.keys(), set);
      };
      const known = await ask().catch(() => ({ state: "wait" as const, card: null, options: [] }));
      if (!stopped()) on.read(++done, places.length, { quad, at, card: { art: r.arts[0]?.ids[0] ?? "", photo: picture, seen, ...known } });
    })());
  };
  for (const [at, p] of places.entries()) {
    if (stopped()) return 0;
    let best: { quad: Quad; read: CardRead } | null = null;
    for (const quad of p.tries) {
      const read = await artAt(quad);
      if (!best || sim(read) > sim(best.read)) best = { quad, read };
      if (firm(read)) break;
    }
    if (p.score > 0 && !firm(best!.read)) {
      // Con el recorte más justo, las esquinas salen más finas.
      const [w, h] = sizeOf(best!.quad), closer = await look(...centre(best!.quad), w * 1.12, h * 1.12);
      if (closer && closer.score > 0 && overlap(closer.quad, best!.quad, 0.5)) { const read = await artAt(closer.quad); if (sim(read) > sim(best!.read)) best = { quad: closer.quad, read }; }
    }
    if (firm(best!.read)) tell(at, best!.quad, best!.read); else unclear.push({ ...best!, at, score: p.score });
  }
  // Si no se ha reconocido ninguna, puede que la foto esté del revés.
  if (!taken.length) { all = true; for (const u of unclear) { if (stopped()) return 0; arts.delete(u.quad); u.read = await artAt(u.quad); if (firm(u.read)) tell(u.at, u.quad, u.read); } }
  // Un hueco vacío de la página también tiene cuatro esquinas: lo dudoso solo cuenta si se parece bastante a una carta y no pisa a otra que ya se sabe cuál es.
  for (const u of unclear) { if (firm(u.read)) continue; if ((u.score >= 2 || (u.score >= 1.4 && sim(u.read) >= 0.45)) && !taken.some((q) => overlap(u.quad, q, 0.8))) tell(u.at, u.quad, u.read); else on.read(++done, places.length, null); }
  await Promise.all(asking);
  return stopped() ? 0 : count;
}
