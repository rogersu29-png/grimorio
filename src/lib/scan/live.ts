// Sigue el vídeo de la cámara mirada a mirada y dice cuándo una carta está vista. Aquí no hay cámara, ni red, ni pantalla: solo la decisión.
import { known, plain, type ArtHit, type Printed } from "./match.ts";

/** Lo que se ha visto en un fotograma donde hay una carta entera. */
export interface Glance { arts: ArtHit[]; printed: Printed; /** La carta recortada, para enseñarla en la lista. */ photo: Blob }
/** Todas las versiones de una ilustración vienen siempre en el mismo orden: la primera sirve para nombrarla. */
export const artOf = (arts: ArtHit[]) => arts[0]?.ids[0] ?? "";

/**
 * Un solo fotograma basta si la ilustración es muy clara. En vídeo se mira muchas veces, y con la regla de las fotos
 * sueltas alguna borrosa acabaría colándose: por eso aquí se pide más, o que dos fotogramas digan lo mismo.
 */
const clear = (arts: ArtHit[]) => !!arts[0] && (arts[0].sim >= 0.62 || (arts[0].sim >= 0.5 && arts[0].sim - (arts[1]?.sim ?? 0) >= 0.12));

/** De varias lecturas de lo impreso, lo que más se repite en cada dato. En los empates, lo último leído, que suele estar mejor enfocado. */
export function mergePrinted(reads: Printed[]): Printed {
  const most = <T extends string | boolean>(all: (T | null)[], same: (v: T) => unknown = (v) => v): T | null => {
    let best: T | null = null, votes = 0;
    for (const v of all) { if (v === null) continue; const n = all.filter((x) => x !== null && same(x) === same(v)).length; if (n >= votes) { best = v; votes = n; } }
    return best;
  };
  return { code: most(reads.map((r) => r.code), plain), number: most(reads.map((r) => r.number), Number), language: most(reads.map((r) => r.language)), foil: most(reads.map((r) => r.foil)) };
}

/** ¿Se ve esta ilustración? Hay cartas con dos ilustraciones casi iguales, y entre un fotograma y otro gana una u otra: cuentan como la misma. */
const shows = (arts: ArtHit[], art: string) => !!art && arts.some((a) => a.ids[0] === art && arts[0].sim - a.sim < 0.08);

/** Fotogramas que se dedican a leer la edición cuando la ilustración sale en varias versiones. */
const READS = 3;
/** Fotogramas seguidos sin carta para darla por retirada. Uno solo puede ser un tirón de la mano. */
const GONE = 2;

export type Step =
  | { kind: "empty" }
  /** Hay una carta, pero todavía no se sabe cuál es. «looks» son los fotogramas que lleva así. */
  | { kind: "unsure"; looks: number }
  /** Se sabe qué ilustración es. «last»: ya no se va a leer más, hay que decidir con esto. */
  | { kind: "card"; art: string; glance: Glance; last: boolean }
  /** Sigue delante la última que se apuntó, u otra versión con la misma ilustración. */
  | { kind: "same"; glance: Glance; /** En cuántos fotogramas se ha leído esa misma edición y número. */ agree: number }
  /** La ilustración no se reconoce, pero sí se lee edición y número: puede bastar si las dos cosas coinciden. */
  | { kind: "text"; glance: Glance; looks: number };

export class Watcher {
  private now: { art: string; arts: ArtHit[]; reads: Printed[]; photo: Blob } | null = null;
  private maybe = ""; private unsure = 0; private gone = 0; private again: Printed[] = []; private last: string;
  /** «last»: ilustración de la última carta apuntada. Mientras siga delante no se vuelve a apuntar sola. */
  constructor(last = "") { this.last = last; }

  /** Se llama con cada fotograma: null si no hay ninguna carta entera. Pueden salir dos pasos: la carta que se ha ido y la que llega. */
  look(g: Glance | null): Step[] {
    if (!g) {
      if (++this.gone < GONE) return [];
      const left = this.leave();
      this.restart(); this.gone = GONE;
      return [...left, { kind: "empty" }];
    }
    this.gone = 0;
    const sure = clear(g.arts) || (known(g.arts) && shows(g.arts, this.maybe)), before = this.now;
    this.maybe = known(g.arts) ? artOf(g.arts) : "";
    if (known(g.arts) && shows(g.arts, this.last)) {
      const left = this.leave();
      this.now = null; this.unsure = 0; this.again = [...this.again, g.printed].slice(-READS);
      const printed = mergePrinted(this.again), agree = this.again.filter((x) => x.code && x.number && printed.code && plain(x.code) === plain(printed.code) && Number(x.number) === Number(printed.number)).length;
      return [...left, { kind: "same", glance: { ...g, printed }, agree }];
    }
    if (before && shows(g.arts, before.art)) {
      before.reads.push(g.printed);
      if (g.arts[0].sim > before.arts[0].sim && artOf(g.arts) === before.art) { before.arts = g.arts; before.photo = g.photo; }
      return [this.step(before)];
    }
    if (sure) {
      const left = this.leave();
      this.now = { art: artOf(g.arts), arts: g.arts, reads: [g.printed], photo: g.photo }; this.unsure = 0; this.again = [];
      return [...left, this.step(this.now)];
    }
    // Un fotograma movido puede parecerse a otra carta: mientras no esté claro, no cambia nada.
    const looks = ++this.unsure;
    if (before && looks >= READS) { const left = this.leave(); this.now = null; return left; }
    return [!before && g.printed.code && g.printed.number ? { kind: "text", glance: g, looks } : { kind: "unsure", looks }];
  }
  /** La carta ya está apuntada: no se repite hasta que pase otra por delante. */
  done(art: string) { this.last = art; this.restart(); }

  private step(n: NonNullable<Watcher["now"]>): Step { return { kind: "card", art: n.art, glance: { arts: n.arts, printed: mergePrinted(n.reads), photo: n.photo }, last: n.reads.length >= READS }; }
  /** Una carta reconocida que se retira antes de leer su edición no se pierde: se decide con lo que haya. */
  private leave(): Step[] { return this.now ? [{ ...this.step(this.now), last: true } as Step] : []; }
  private restart() { this.now = null; this.maybe = ""; this.unsure = 0; this.gone = 0; this.again = []; }
}
