import { fetchCards, fetchPrinted, type Card } from "../api";
import { decide, plain, readPrinted, type ArtHit, type Printed, type ScanResult, type Verdict } from "./match";
import { loadFiles, spanishSets, type Manifest } from "./pack";
import type { FromWorker, ToWorker } from "./worker";

type Ask = ToWorker extends infer M ? (M extends { id: number } ? Omit<M, "id"> : never) : never;
/** El hilo que reconoce. Se abre al entrar en el escáner y se cierra al salir, para no ocupar memoria. */
export class Scanner {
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
  private ask(m: Ask, move: Transferable[]) {
    return new Promise<FromWorker>((ok, bad) => { const id = ++this.next; this.waiting.set(id, { ok, bad }); this.worker.postMessage({ ...m, id }, move); });
  }
  /** Devuelve cuántas imágenes de cartas conoce. */
  async load(m: Manifest): Promise<number> {
    const files = await loadFiles(m), r = await this.ask({ load: files }, Object.values(files));
    return "ready" in r ? r.ready : 0;
  }
  async scan(photo: ImageBitmap): Promise<ScanResult> {
    const r = await this.ask({ photo }, [photo]);
    if (!("result" in r)) throw new Error("El escáner no ha respondido.");
    return r.result;
  }
  close() { this.worker.terminate(); this.waiting.clear(); }
}

/** Lo que se ha visto en la foto. Se guarda para poder terminar cuando vuelva la conexión. */
export interface Seen { arts: ArtHit[]; printed: Printed }
export const seenIn = (r: Extract<ScanResult, { found: true }>): Seen => ({ arts: r.arts, printed: readPrinted(r.lines) });

/** Consulta las fichas de las versiones posibles y decide. Las promociones comparten edición y número impresos con la carta normal. */
export async function resolve(seen: Seen, knownSets: Iterable<string>, set?: string): Promise<Verdict<Card>> {
  const { code, number } = seen.printed, sets = code ? [...knownSets].filter((s) => plain(s) === plain(code) || plain(s) === plain(`p${code}`)) : [], n = number ? String(Number(number)) : "";
  const ids = [...new Set(seen.arts.flatMap((a) => a.ids))];
  const [cards, byText, spanish] = await Promise.all([fetchCards(ids), sets.length && n ? fetchPrinted(sets, [n, `${n}p`, `${n}s`]) : Promise.resolve([]), spanishSets()]);
  return decide(seen, new Map(cards.map((c) => [c.id, c])), byText, { set, spanish });
}
