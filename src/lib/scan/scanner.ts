import { fetchCards, fetchPrinted, type Card } from "../api";
import { PRINTED_SINCE, decide, plain, readPrinted, type ArtHit, type Line, type Printed, type ScanResult, type Verdict } from "./match";
import { loadFiles, spanishSets, type Manifest } from "./pack";
import type { Quad } from "./geometry";
import type { CardRead, Edges, FromWorker, ToWorker } from "./worker";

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
  ask(m: Ask, move: Transferable[]) {
    return new Promise<FromWorker>((ok, bad) => { const id = ++this.next; this.waiting.set(id, { ok, bad }); this.worker.postMessage({ ...m, id }, move); });
  }
  close() { this.worker.terminate(); this.waiting.clear(); }
}

const EDGES = ["motor.dat", "bordes.onnx"];
/** Los hilos que reconocen: uno mira la carta y los demás buscan los bordes. Se abren al entrar en el escáner y se cierran al salir, para no ocupar memoria. */
export class Scanner {
  private eyes: { thread: Thread; busy: number }[];
  private reader = new Thread();
  /** «lanes»: cuántos hilos buscan bordes a la vez. Con una carta basta uno. */
  constructor(readonly lanes = 1) { this.eyes = Array.from({ length: lanes }, () => ({ thread: new Thread(), busy: 0 })); }
  async load(m: Manifest): Promise<void> {
    const files = await loadFiles(m), pick = (f: (name: string) => boolean) => Object.fromEntries(Object.entries(files).filter(([n]) => f(n)).map(([n, b]) => [n, n === "motor.dat" ? b.slice(0) : b]));
    const edges = pick((n) => EDGES.includes(n)), rest = pick((n) => n !== "bordes.onnx");
    // Cada hilo se queda con su copia: el último, con la original.
    const copy = (i: number) => (i === this.eyes.length - 1 ? edges : Object.fromEntries(Object.entries(edges).map(([n, b]) => [n, b.slice(0)])));
    await Promise.all([...this.eyes.map((e, i) => { const own = copy(i); return e.thread.ask({ load: own }, Object.values(own)); }), this.reader.ask({ load: rest }, Object.values(rest))]);
  }
  /** Busca la carta en la imagen. La imagen vuelve, para mirarla después. */
  async find(photo: ImageBitmap): Promise<Edges & { photo: ImageBitmap }> {
    const eye = this.eyes.reduce((a, b) => (b.busy < a.busy ? b : a));
    eye.busy++;
    const r = await eye.thread.ask({ find: photo }, [photo]).finally(() => { eye.busy--; });
    if (!("edges" in r)) throw new Error("El escáner no ha respondido.");
    return { ...r.edges, photo: r.photo };
  }
  /** «full» false: solo la ilustración y del derecho, que es bastante más rápido. «search»: insistir en la edición si la ilustración sale en varias. */
  async read(photo: ImageBitmap, quad: Quad, full = true, search = false): Promise<CardRead> {
    const r = await this.reader.ask({ read: photo, quad, full, search }, [photo]);
    if (!("card" in r)) throw new Error("El escáner no ha respondido.");
    return r.card;
  }
  /** Solo lo impreso abajo. */
  async print(photo: ImageBitmap, quad: Quad): Promise<Line[]> {
    const r = await this.reader.ask({ print: photo, quad }, [photo]);
    if (!("lines" in r)) throw new Error("El escáner no ha respondido.");
    return r.lines;
  }
  /** Una foto suelta, de principio a fin. */
  async scan(photo: ImageBitmap): Promise<ScanResult> {
    const { quad, score, photo: back } = await this.find(photo);
    if (!quad) { back.close(); return { found: false, score, ms: [] }; }
    return { found: true, score, ...await this.read(back, quad, true, true) };
  }
  close() { for (const e of this.eyes) e.thread.close(); this.reader.close(); }
}

/** Lo que se ha visto en la foto. Se guarda para poder terminar cuando vuelva la conexión. */
export interface Seen { arts: ArtHit[]; printed: Printed }
export const seenIn = (r: Extract<ScanResult, { found: true }>): Seen => ({ arts: r.arts, printed: readPrinted(r.lines) });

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
export async function resolve(seen: Seen, knownSets: Sets, set?: string): Promise<Verdict<Card>> {
  const { code, number } = seen.printed, sets = code ? [...knownSets.keys()].filter((s) => plain(s) === plain(code) || plain(s) === plain(`p${code}`)) : [], n = number ? String(Number(number)) : "";
  const ids = [...new Set(seen.arts.flatMap((a) => a.ids))];
  const [cards, byText, spanish] = await Promise.all([cardsOf(ids), sets.length && n ? fetchPrinted(sets, [n, `${n}p`, `${n}s`]) : Promise.resolve([]), spanishSets()]);
  return decide(seen, new Map(cards.map((c) => [c.id, c])), byText, { set, spanish, old: (c) => !printsIts(c, knownSets) });
}
