import type { Card } from "../api";
import { toDataUrl } from "./camera";
import { inRows, overlap, sizeOf, type Quad } from "./geometry";
import { NOTHING, keyOf, matches, readPrinted, rival, type ArtHit } from "./match";
import { artCards, printsIts, resolve, type Scanner, type Seen, type Sets } from "./scanner";

/** Una carta de la caja. sure: se sabe la versión; pick: se sabe la carta, no la edición; ask: se parece a varias; none: no se reconoce; wait: falta conexión. */
export interface BoxCard {
  id: string; art: string; photo: string; state: "sure" | "pick" | "ask" | "none" | "wait"; card: Card | null; options: Card[]; seen: Seen;
  /** Cuántas veces sale en las fotos. */ times: number;
  /** La ha elegido a mano. */ picked?: boolean;
}
/** Una carta vista en la foto. Llega dos veces: en cuanto se reconoce, y cuando se sabe su nombre, su edición y su precio. */
export interface Found { /** Su puesto en la foto, por filas. */ at: number; quad: Quad; /** Se está seguro de qué carta es. */ sure: boolean; seen: Seen; card: Omit<BoxCard, "id" | "times"> | null }

/** Lo que ya se sabía de una carta justo antes de la foto, por el vídeo. */
export interface Hint { quad: Quad; arts: ArtHit[] }

const sim = (arts: ArtHit[]) => arts[0]?.sim ?? 0;
/** Aquí se decide una compra: ante la duda se pregunta. Es más estricto que con una foto de una sola carta. */
export const firm = (arts: ArtHit[]) => sim(arts) >= 0.66 || (sim(arts) >= 0.5 && sim(arts) - rival(arts) >= 0.13);
/** ¿Está la que se creía entre las que más se parecen ahora? */
export const alike = (now: ArtHit[], before: ArtHit[]) => now.some((a) => keyOf(a) === keyOf(before[0]));
/** Ni parecido: no es ninguna carta que se conozca. */
const FAINT = 0.42;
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
  const v = await resolve(seen, sets, set);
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
  const { found, photo, of } = await s.find(shot), spots = inRows(found);
  const asking: Promise<void>[] = [];
  try {
    if (stopped()) return;
    on.found(spots.map((x) => x.quad));
    for (let i = 0; i < spots.length; i += GROUP) {
      const cards = await s.read(of, spots.slice(i, i + GROUP).map((x) => x.quad));
      if (stopped()) return;
      for (const [j, c] of cards.entries()) {
        const at = i + j, quad = c.quad, arts = firm(c.arts) ? c.arts : before.find((b) => firm(b.arts) && overlap(b.quad, quad, 0.3) && alike(c.arts, b.arts))?.arts ?? c.arts, sure = firm(arts);
        // Un hueco vacío de la página también tiene cuatro esquinas.
        if (c.real < 0.5 || (!sure && sim(arts) < FAINT && c.real < 0.85)) continue;
        const seen: Seen = { arts, printed: NOTHING };
        on.read({ at, quad, sure, seen, card: null });
        // La consulta y la lectura van por su lado: mientras vuelven, ya se están mirando las demás.
        asking.push((async () => {
          const picture = await toDataUrl(c.crop), tell = (known: Named) => { if (!stopped()) on.read({ at, quad, sure, seen, card: { art: keyOf(arts[0]), photo: picture, seen, ...known } }); };
          try {
            let known = await name(seen, sure, sets, set);
            if (sizeOf(quad)[0] >= LEGIBLE && !stopped() && (known.state === "ask" || known.state === "none" || (known.state === "pick" && known.options.some((o) => printsIts(o, sets))))) {
              tell(known);
              seen.printed = readPrinted(await s.print(photo, quad, true));
              known = await name(seen, sure, sets, set);
            }
            tell(known);
          } catch { tell({ state: "wait", card: null, options: [] }); }
        })());
      }
    }
  } finally { void Promise.all(asking).finally(() => photo.close()); }
}
