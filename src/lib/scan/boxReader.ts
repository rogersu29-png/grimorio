import type { Card } from "../api";
import { toDataUrl } from "./camera";
import { inRows, likeNear, overlap, shared, sizeOf, type Quad } from "./geometry";
import { NOTHING, keyOf, matches, mute, readPrinted, rival, type ArtHit, type Border } from "./match";
import { artCards, printsIts, resolve, type Scanner, type Seen, type Sets } from "./scanner";
import type { CardRead } from "./worker";

/** Una carta de la caja. sure: se sabe la versión; pick: se sabe la carta, no la edición; ask: se parece a varias; none: no se reconoce; wait: falta conexión. */
export interface BoxCard {
  id: string; art: string; photo: string; state: "sure" | "pick" | "ask" | "none" | "wait"; card: Card | null; options: Card[]; seen: Seen;
  /** Cuántas veces sale en las fotos. */ times: number;
  /** La ha elegido a mano. */ picked?: boolean;
}
/** Una carta vista en la foto. Llega dos veces: en cuanto se reconoce, y cuando se sabe su nombre, su edición y su precio. */
export interface Found { /** Su puesto en la foto, por filas. */ at: number; quad: Quad; /** Se está seguro de qué carta es. */ sure: boolean; seen: Seen; card: Omit<BoxCard, "id" | "times"> | null }

/** Lo que ya se sabía de una carta justo antes de la foto, por el vídeo. */
export interface Hint { quad: Quad; arts: ArtHit[]; border?: Border }

const sim = (arts: ArtHit[]) => arts[0]?.sim ?? 0;
/** Aquí se decide una compra: ante la duda se pregunta. Es más estricto que con una foto de una sola carta. */
export const firm = (arts: ArtHit[]) => sim(arts) >= 0.65 || (sim(arts) >= 0.5 && sim(arts) - rival(arts) >= 0.13);
/** ¿Está la que se creía entre las que más se parecen ahora? */
export const alike = (now: ArtHit[], before: ArtHit[]) => now.some((a) => keyOf(a) === keyOf(before[0]));
/** Por debajo ni se propone: no se parece a ninguna carta que se conozca. */
const FAINT = 0.5;
/** Nota del buscador a partir de la cual hay una carta, aunque no se sepa cuál. */
const CLEAR = 0.5;
/** Por debajo de este ancho, en puntos, lo impreso abajo no se puede leer. */
const LEGIBLE = 300;
/** Cartas que se miran de una vez: pocas, para que se vayan pintando. */
const GROUP = 3;

/** De una carta ya elegida a mano, con qué versiones comparte ilustración. */
export async function versionsOf(seen: Seen, card: Card): Promise<Card[]> {
  const art = seen.arts.find((a) => a.ids.includes(card.id));
  return art ? artCards([art]).then((l) => l.flat()).catch(() => [card]) : [card];
}
type Named = Pick<BoxCard, "state" | "card" | "options">;
async function name(seen: Seen, sure: boolean, sets: Sets, set: string): Promise<Named> {
  let v = await resolve(seen, sets, set);
  // La expansión fijada sirve para no tener que elegir versión. En una caja puede haber cartas de otras: no por eso dejan de reconocerse.
  if (set && (v.kind === "unknown" || (v.kind === "doubt" && v.why !== "versions"))) { v = await resolve(seen, sets); set = ""; }
  if (v.kind === "sure" && (sure || matches(v.card, seen.printed))) return { state: "sure", card: v.card, options: v.options };
  if (v.kind === "doubt" && v.why === "versions" && sure) return { state: "pick", card: null, options: v.options };
  // Una propuesta por ilustración: primero se dice qué carta es, y después la edición.
  const options = (await artCards(seen.arts.filter((a) => a.sim >= FAINT))).flatMap((l) => l.find((c) => !set || c.set_code === set) ?? []);
  return { state: options.length ? "ask" : "none", card: null, options };
}
/** Vuelve a consultar una carta que se vio sin conexión. */
export const again = (c: BoxCard, sets: Sets, set: string) => name(c.seen, firm(c.seen.arts), sets, set);

/**
 * Busca las cartas de la foto y dice cuál es cada una, según las va sabiendo. Termina cuando las ha mirado todas: ya se puede mirar otra foto.
 * Lo que tarda más, que es leer la edición impresa y consultar los precios, sigue por su cuenta.
 * «before»: lo que se veía en el vídeo. Si una carta sale movida en la foto, pero antes se reconoció ahí mismo y en la foto también se parece, vale lo de antes.
 */
export async function readBox(s: Scanner, shot: ImageBitmap, before: Hint[], sets: Sets, set: string, on: { found: (l: Quad[]) => void; read: (f: Found) => void }, stopped: () => boolean): Promise<void> {
  const { found, photo, of } = await s.find(shot), spots = inRows(found), asking: Promise<void>[] = [], known: Quad[] = [], doubts: { at: number; c: CardRead }[] = [];
  /** La misma carta, encontrada dos veces. */
  const twice = (q: Quad) => known.some((k) => shared(k, q) > 0.5);
  const note = (at: number, { quad, arts, crop, border }: CardRead) => {
    const sure = firm(arts), seen: Seen = { arts, printed: NOTHING, border };
    known.push(quad);
    on.read({ at, quad, sure, seen, card: null });
    // La consulta y la lectura van por su lado: mientras vuelven, ya se están mirando las demás.
    asking.push((async () => {
      const picture = await toDataUrl(crop), tell = (n: Named) => { if (!stopped()) on.read({ at, quad, sure, seen, card: { art: keyOf(arts[0]), photo: picture, seen, ...n } }); };
      try {
        let named = await name(seen, sure, sets, set);
        const open = sizeOf(quad)[0] >= LEGIBLE && !stopped() && named.state !== "sure", foot = open && (named.state !== "pick" || named.options.some((o) => printsIts(o, sets))), kind = open && mute(arts[0]);
        if (foot || kind) {
          tell(named);
          const [lines, language] = await Promise.all([foot ? s.print(photo, quad, true) : [], kind ? s.tongue(photo, quad) : null]), printed = readPrinted(lines);
          seen.printed = { ...printed, language: printed.language ?? language };
          named = await name(seen, sure, sets, set);
        }
        tell(named);
      } catch { tell({ state: "wait", card: null, options: [] }); }
    })());
  };
  try {
    if (stopped()) return;
    on.found(spots.map((x) => x.quad));
    for (let i = 0; i < spots.length; i += GROUP) {
      const cards = await s.read(of, spots.slice(i, i + GROUP).map((x) => x.quad));
      if (stopped()) return;
      for (const [j, c] of cards.entries()) {
        const old = firm(c.arts) ? undefined : before.find((b) => firm(b.arts) && overlap(b.quad, c.quad, 0.3) && alike(c.arts, b.arts)), seen = old ? { ...c, arts: old.arts } : c;
        if (c.real < 0.5 || !firm(seen.arts)) doubts.push({ at: i + j, c: seen }); else if (!twice(c.quad)) note(i + j, seen);
      }
    }
    // Las que no se han reconocido puede que tengan mal puestas las esquinas: se prueba como están puestas sus vecinas.
    const again = known.length > 1 && doubts.length ? await s.read(of, doubts.map((d) => likeNear(d.c.quad, known))) : [];
    if (stopped()) return;
    for (const [k, { at, c }] of doubts.entries()) {
      const second = again[k], good = second && second.real > 0.5 && firm(second.arts) ? second : c;
      // Un hueco vacío de la página también tiene cuatro esquinas, pero ni el buscador ni el ojo lo ven claro.
      if (!twice(good.quad) && (good !== c || (c.real >= 0.5 && spots[at].score >= CLEAR))) note(at, good);
    }
  } finally { void Promise.all(asking).finally(() => photo.close()); }
}
