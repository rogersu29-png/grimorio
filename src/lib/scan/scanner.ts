import { fetchCards, fetchPrinted, type Card } from "../api";
import { PRINTED_SINCE, decide, known, mute, plain, readPrinted, type ArtHit, type Line, type Reading, type ScanResult, type Verdict } from "./match";
import { loadFiles, spanishSets, type Manifest } from "./pack";
import { around, main, type Quad, type Region, type Spot } from "./geometry";
import { tongue } from "./tongue";
import type { CardRead, FromWorker, ToWorker } from "./worker";

type Ask = ToWorker extends infer M ? (M extends { id: number } ? Omit<M, "id"> : never) : never;
class Thread {
  private worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  private waiting = new Map<number, { ok: (m: FromWorker) => void; bad: (e: Error) => void }>();
  private next = 0;
  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      const w = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if ("error" in data) w?.bad(new Error(data.error)); else w?.ok(data);
    };
    this.worker.onerror = () => { for (const w of this.waiting.values()) w.bad(new Error("El escáner se ha parado. Ciérralo y vuelve a abrirlo.")); this.waiting.clear(); };
  }
  ask(m: Ask, move: Transferable[] = []) {
    return new Promise<FromWorker>((ok, bad) => { const id = ++this.next; this.waiting.set(id, { ok, bad }); this.worker.postMessage({ ...m, id }, move); });
  }
  close() { this.worker.terminate(); this.waiting.clear(); }
}

const TEXT = ["texto.onnx", "letras.json"];
/** Los hilos que reconocen: uno mira y el otro lee lo impreso. Se abren al entrar en el escáner y se cierran al salir, para no ocupar memoria. */
export class Scanner {
  private eye = new Thread();
  private reader = new Thread();
  private reading: Promise<unknown> = Promise.resolve();
  /** Termina en cuanto se pueden reconocer cartas. El lector se prepara después, sin hacer esperar. */
  async load(m: Manifest): Promise<void> {
    const files = await loadFiles(m), pick = (f: (name: string) => boolean) => Object.fromEntries(Object.entries(files).filter(([n]) => f(n)));
    const text: Record<string, ArrayBuffer> = { ...pick((n) => TEXT.includes(n)), "motor.dat": files["motor.dat"].slice(0) }, rest = pick((n) => !TEXT.includes(n));
    await this.eye.ask({ load: rest }, Object.values(rest));
    this.reading = this.reader.ask({ load: text }, Object.values(text));
    // Si falla, quien quiera leer se enterará; reconocer sigue funcionando.
    this.reading.catch(() => undefined);
  }
  /** Un fotograma del vídeo. La imagen vuelve, para leerla después si hace falta. */
  async live(photo: ImageBitmap, fresh: boolean, guide: Quad | null): Promise<{ spots: Spot[]; seen: CardRead | null; photo: ImageBitmap }> {
    const r = await this.eye.ask({ live: photo, fresh, guide }, [photo]);
    if (!("spots" in r)) throw new Error(SILENT);
    return r;
  }
  /** Dónde está cada carta de la foto. La foto se queda a mano para mirar luego cada una: «of» dice cuál es. */
  async find(photo: ImageBitmap): Promise<{ found: Spot[]; photo: ImageBitmap; of: number }> {
    const r = await this.eye.ask({ find: photo }, [photo]);
    if (!("found" in r)) throw new Error(SILENT);
    return { ...r, of: r.id };
  }
  /** Qué carta hay en cada sitio de esa foto. */
  async read(of: number, quads: Quad[], crop = true): Promise<CardRead[]> {
    const r = await this.eye.ask({ of, quads, crop });
    if (!("cards" in r)) throw new Error(SILENT);
    return r.cards;
  }
  /** Lo impreso abajo. «search»: insistir si no se lee en su sitio. */
  print(photo: ImageBitmap, quad: Quad, search: boolean): Promise<Line[]> { return this.lines(photo, quad, FOOT, (print, q) => ({ print, quad: q, search })); }
  /** En qué idioma está, por la línea del tipo. */
  async tongue(photo: ImageBitmap, quad: Quad): Promise<"es" | "en" | null> { return tongue((await this.lines(photo, quad, KIND, (kind, q) => ({ kind, quad: q }))).map((l) => l.text)); }
  /** Lee un trozo de la carta. Solo viaja ese trozo de la foto. */
  private async lines(photo: ImageBitmap, quad: Quad, part: Region, ask: (piece: ImageBitmap, quad: Quad) => Ask): Promise<Line[]> {
    const [x, y, w, h] = around(quad, part, photo.width, photo.height);
    if (w < 8 || h < 4) return [];
    const piece = await createImageBitmap(photo, x, y, w, h);
    await this.reading;
    const r = await this.reader.ask(ask(piece, quad.map(([a, b]) => [a - x, b - y]) as Quad), [piece]);
    if (!("lines" in r)) throw new Error(SILENT);
    return r.lines;
  }
  /** Una foto suelta de una carta, de principio a fin. */
  async scan(photo: ImageBitmap): Promise<ScanResult> {
    const { width, height } = photo, { found, photo: back, of } = await this.find(photo), one = main(found, width, height);
    try {
      if (!one) return { found: false };
      const [{ quad, arts, border, crop }] = await this.read(of, [one.quad]), sure = known(arts);
      const [lines, language] = await Promise.all([this.print(back, quad, sure && arts[0].ids.length > 1), sure && mute(arts[0]) ? this.tongue(back, quad) : null]), printed = readPrinted(lines);
      return { found: true, quad, crop, seen: { arts, border, printed: { ...printed, language: printed.language ?? language } } };
    } finally { back.close(); }
  }
  close() { this.eye.close(); this.reader.close(); }
}
const SILENT = "El escáner no ha respondido.";
/** Parte de abajo a la izquierda de la carta, donde está lo impreso, con margen para buscarlo. */
const FOOT: Region = [-0.03, 0.84, 0.5, 1.03];
/** La línea del tipo, con margen. */
const KIND: Region = [0, 0.52, 0.8, 0.65];

/** Lo que se ha visto en la foto. Se guarda para poder terminar cuando vuelva la conexión. */
export type Seen = Reading;

/** Fichas ya pedidas mientras el escáner está abierto: la misma carta se mira varias veces seguidas. */
let asked = new Map<string, Card | null>();
export const forgetCards = () => { asked = new Map(); };
async function cardsOf(ids: string[]): Promise<Card[]> {
  const memory = asked, missing = ids.filter((i) => !memory.has(i));
  if (missing.length) { const found = new Map((await fetchCards(missing)).map((c) => [c.id, c])); for (const i of missing) memory.set(i, found.get(i) ?? null); }
  return ids.flatMap((i) => memory.get(i) ?? []);
}

/** Las versiones que llevan cada una de esas ilustraciones, en el mismo orden. */
export async function artCards(arts: ArtHit[]): Promise<Card[][]> {
  const cards = new Map((await cardsOf([...new Set(arts.flatMap((a) => a.ids))])).map((c) => [c.id, c]));
  return arts.map((a) => a.ids.flatMap((i) => cards.get(i) ?? [])).filter((l) => l.length);
}

/** Las expansiones que hay en Grimorio y cuándo salieron. */
export type Sets = Map<string, { released_at: string | null }>;
/** ¿Lleva esta versión impresos abajo la edición y el número? Si no se sabe la fecha, se supone que sí. */
export const printsIts = (c: Card, sets: Sets) => (sets.get(c.set_code)?.released_at ?? PRINTED_SINCE) >= PRINTED_SINCE;

/** Consulta las fichas de las versiones posibles y decide. Las promociones comparten edición y número impresos con la carta normal. */
export async function resolve(seen: Seen, knownSets: Sets, set?: string, usual?: string): Promise<Verdict<Card>> {
  const { code, number } = seen.printed, sets = code ? [...knownSets.keys()].filter((s) => plain(s) === plain(code) || plain(s) === plain(`p${code}`)) : [], n = number ? String(Number(number)) : "";
  const ids = [...new Set(seen.arts.flatMap((a) => a.ids))];
  const [cards, byText, spanish] = await Promise.all([cardsOf(ids), sets.length && n ? fetchPrinted(sets, [n, `${n}p`, `${n}s`]) : Promise.resolve([]), spanishSets()]);
  return decide(seen, new Map(cards.map((c) => [c.id, c])), byText, { set, spanish, usual, old: (c) => !printsIts(c, knownSets) });
}
