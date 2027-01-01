// Reconoce las cartas dentro del dispositivo, en hilos aparte para que la pantalla no se pare. La foto no sale de aquí.
import * as ort from "onnxruntime-web/wasm";
import { best, box, flip, main, onPhoto, sizeOf, straighten, type Pixels, type Quad, type Region, type Spot } from "./geometry";
import { readPrinted, type ArtHit, type Border, type Line } from "./match";
import { DIM, Prints } from "./dot";

/**
 * Hay dos hilos con este mismo código. El «ojo» busca las cartas y dice cuáles son; el «lector» lee lo impreso abajo, que tarda más,
 * sin que el otro tenga que esperar.
 */
export type ToWorker = { id: number } & (
  | { load: Record<string, ArrayBuffer> }
  /** Un fotograma del vídeo: la carta que se enseña y cuál es. «fresh»: la anterior ya no está, no se suma lo que se vio de ella. */
  | { live: ImageBitmap; fresh: boolean; guide: Quad | null }
  /** Todas las cartas de una foto. */
  | { find: ImageBitmap }
  /** Cuáles son las de esos sitios de la última foto, la del mensaje «of». «crop»: con su recorte, para la lista. */
  | { of: number; quads: Quad[]; crop: boolean }
  /** Las dos líneas de abajo a la izquierda, en un recorte de la carta. «search»: si no están en su sitio, buscarlas alrededor. */
  | { print: ImageBitmap; quad: Quad; search: boolean }
  /** La línea del tipo, en un recorte de la carta. */
  | { kind: ImageBitmap; quad: Quad });
export type FromWorker = { id: number } & (
  | { error: string } | { ready: number }
  | { spots: Spot[]; seen: CardRead | null; photo: ImageBitmap }
  | { found: Spot[]; photo: ImageBitmap }
  | { cards: CardRead[] }
  | { lines: Line[] });
export interface CardRead {
  /** Esquinas afinadas. */ quad: Quad;
  /** Lo más parecido, sumando los fotogramas de la misma carta si es vídeo. */ arts: ArtHit[];
  /** Cuánto se parece el hueco a una carta, de 0 a 1. */ real: number;
  /** Color del borde, si se ve claro. */ border: Border;
  /** La carta recortada y recta, para enseñarla en la lista. Vacía si no se ha pedido. */ crop: Blob;
}

ort.env.wasm.numThreads = 1; // GitHub Pages no permite repartir el trabajo entre varios hilos
ort.env.logLevel = "error";
/** Lo que mira el ojo: la carta recta con un poco de alrededor, para poder corregir las esquinas. */
const EYE_W = 160, EYE_H = 224, MX = 0.06, MY = (1 - ((1 - 2 * MX) * EYE_W * 88) / 63 / EYE_H) / 2, AROUND: Region = [-MX / (1 - 2 * MX), -MY / (1 - 2 * MY), 1 + MX / (1 - 2 * MX), 1 + MY / (1 - 2 * MY)];
const ROW = 16 + 8 + 4 + DIM, CELL = 8, ALL: Region = [0, 0, 1, 1];
/** Puntos de la imagen donde se buscan las cartas: con una basta menos que con una página entera. */
const LIVE = 110_000, WIDE = 200_000;
/** Nota a partir de la cual hay una carta. */
const SEEN = 0.3;
const LINES: Region[] = [[26 / 745, 962 / 1040, 298 / 745, 995.3 / 1040], [26 / 745, 992 / 1040, 298 / 745, 1029 / 1040]];
/** Lo impreso son dos líneas muy finas: con las esquinas un poco desviadas se quedan fuera. Estas tiras de una línea de alto las encuentran más arriba o más abajo, empezando por donde es más fácil que estén. */
const SEARCH: Region[] = [-0.009, 0.009, -0.027, 0.027, -0.045].map((d) => [0.01, 0.926 + d, 0.28, 0.958 + d]);

/** La línea del tipo está algo más abajo desde 2003. */
const KINDS: Region[] = [0.551, 0.569].map((y) => [0.065, y, 0.74, y + 0.05]);

let finder: ort.InferenceSession, eye: ort.InferenceSession, text: ort.InferenceSession, letters: string[];
/** Una parte del índice: empieza en la fila «from» y lleva los identificadores, las ilustraciones y a qué carta corresponde cada imagen. */
interface Block { es: boolean; n: number; from: number; ids: Uint8Array; arts: Uint32Array; oracles: Uint8Array }
let blocks: Block[] = [], prints: Prints;
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0")), hex = (b: Uint8Array) => Array.from(b, (v) => HEX[v]).join("");
function uuid(b: Block, i: number) { const h = hex(b.ids.subarray(i * 16, i * 16 + 16)); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; }

async function load(files: Record<string, ArrayBuffer>) {
  ort.env.wasm.wasmBinary = await new Response(new Blob([files["motor.dat"]]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const open = (name: string) => ort.InferenceSession.create(new Uint8Array(files[name]), { executionProviders: ["wasm"] });
  if (files["texto.onnx"]) { text = await open("texto.onnx"); letters = ["", ...JSON.parse(new TextDecoder().decode(files["letras.json"])) as string[], " "]; return 0; }
  [finder, eye] = [await open("busca.onnx"), await open("ojo.onnx")];
  // Las cartas en español van aparte.
  const names = Object.keys(files).filter((n) => /^(indice|nuevas).*\.bin$/.test(n)), total = names.reduce((n, f) => n + files[f].byteLength / ROW, 0);
  let from = 0;
  try { prints = new Prints(total); } catch { throw new Error("No queda memoria para el escáner. Cierra otras aplicaciones y vuelve a abrirlo."); }
  blocks = names.map((name) => {
    const buf = files[name], n = buf.byteLength / ROW, b: Block = { es: name.includes("-es"), n, from, ids: new Uint8Array(buf.slice(0, n * 16)), arts: new Uint32Array(buf.slice(n * 16, n * 24)), oracles: new Uint8Array(buf.slice(n * 24, n * 28)) };
    prints.add(new Int8Array(buf, n * 28, n * DIM));
    from += n;
    return b;
  });
  return total;
}

const canvas = new OffscreenCanvas(1, 1), ctx = canvas.getContext("2d", { willReadFrequently: true })!;
/** Los puntos de una imagen. Se sacan una sola vez: en muchos móviles está en la tarjeta gráfica, y traerla cuesta más que mirarla. */
function pixels(photo: ImageBitmap): Pixels {
  const { width, height } = photo;
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  ctx.drawImage(photo, 0, 0);
  const out = ctx.getImageData(0, 0, width, height);
  // Una foto grande no se deja dos veces en memoria.
  if (width * height > 4e6) canvas.width = canvas.height = 1;
  return out;
}

/** Busca las cartas en un trozo de la foto. */
async function spotsIn(photo: Pixels, points: number, [x, y, w, h]: number[] = [0, 0, photo.width, photo.height]): Promise<Spot[]> {
  const k = Math.sqrt(points / (w * h)), W = Math.max(160, Math.round((w * k) / 32) * 32), H = Math.max(160, Math.round((h * k) / 32) * 32), n = W * H, t = new Float32Array(3 * n);
  straighten(photo, box(x, y, w, h), ALL, W, H, (c, i, v) => { t[c * n + i] = v; });
  const out = await finder.run({ x: new ort.Tensor("float32", t, [1, 3, H, W]) }), note = out.nota.data as Float32Array, at = out.esquinas.data as Float32Array, cols = W / CELL, cells = note.length, l: Spot[] = [];
  for (let c = 0; c < cells; c++) {
    if (note[c] < SEEN) continue;
    const ox = ((c % cols) + 0.5) * CELL, oy = (Math.floor(c / cols) + 0.5) * CELL;
    l.push({ score: note[c], quad: [0, 1, 2, 3].map((i) => [x + ((ox + at[2 * i * cells + c]) * w) / W, y + ((oy + at[(2 * i + 1) * cells + c]) * h) / H]) as Quad });
  }
  return best(l);
}
/** Todas las cartas de una foto. Si salen pequeñas, se vuelve a mirar por trozos, más de cerca. */
async function findAll(photo: Pixels): Promise<Spot[]> {
  const { width: w, height: h } = photo, first = await spotsIn(photo, WIDE), size = first.map((s) => sizeOf(s.quad)[0]).sort((a, b) => a - b)[first.length >> 1] ?? 0, seen = size * Math.sqrt(WIDE / (w * h));
  if (!first.length || seen > 62) return first;
  const l = [...first], tw = w * 0.56, th = h * 0.56;
  for (const x of [0, w - tw]) for (const y of [0, h - th]) for (const s of await spotsIn(photo, WIDE, [x, y, tw, th])) {
    // Las que corta el borde del trozo se ven enteras en otro.
    if (s.quad.every(([a, b]) => a > x + (x ? tw * 0.01 : -tw) && a < x + tw + (x ? tw : -tw * 0.01) && b > y + (y ? th * 0.01 : -th) && b < y + th + (y ? th : -th * 0.01))) l.push({ ...s, score: s.score + 0.02 });
  }
  return best(l);
}

interface Look { quad: Quad; vec: Float32Array; kind: number[]; border: Border }
/** Nota a partir de la cual se cree el color del borde. */
const EDGE = 0.9;
/** La huella de cada carta, sus esquinas corregidas y si está del derecho. */
async function eyes(photo: Pixels, quads: Quad[]): Promise<Look[]> {
  const n = EYE_W * EYE_H, x = new Float32Array(quads.length * 3 * n);
  quads.forEach((q, j) => straighten(photo, q, AROUND, EYE_W, EYE_H, (c, i, v) => { x[(j * 3 + c) * n + i] = v; }));
  const out = await eye.run({ x: new ort.Tensor("float32", x, [quads.length, 3, EYE_H, EYE_W]) }), vec = out.huella.data as Float32Array, at = out.esquinas.data as Float32Array, kind = out.tipo.data as Float32Array, edge = out.borde?.data as Float32Array | undefined;
  const part = (v: Float32Array, j: number) => { const e = Array.from(v.subarray(j * 3, j * 3 + 3), Math.exp), all = e[0] + e[1] + e[2]; return e.map((x) => x / all); };
  return quads.map((q, j) => {
    const card = [0, 1, 2, 3].map((i) => [(at[j * 8 + i * 2] - MX) / (1 - 2 * MX), (at[j * 8 + i * 2 + 1] - MY) / (1 - 2 * MY)]), [black, white] = edge ? part(edge, j) : [0, 0];
    return { quad: onPhoto(q, card), vec: vec.slice(j * DIM, (j + 1) * DIM), kind: part(kind, j), border: black > EDGE ? "black" : white > EDGE ? "white" : null };
  });
}
/** Cuánto se ha movido la esquina que más, en anchos de carta. */
const moved = (a: Quad, b: Quad) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]))) / sizeOf(b)[0];
/** Veces que se puede volver a mirar la misma carta. */
const AGAIN = 2;
/** Mira cada carta y, si las esquinas no estaban bien puestas o está del revés, la vuelve a mirar. */
async function study(photo: Pixels, quads: Quad[]): Promise<Look[]> {
  const from = [...quads], looks = await eyes(photo, quads);
  let left = quads.map((_, j) => j);
  for (let turn = 0; turn < AGAIN && left.length; turn++) {
    left = left.filter((j) => looks[j].kind[1] > 0.5 || (looks[j].kind[2] < 0.5 && moved(looks[j].quad, from[j]) > 0.022));
    if (!left.length) break;
    const next = left.map((j) => (looks[j].kind[1] > 0.5 ? flip(from[j]) : looks[j].quad));
    (await eyes(photo, next)).forEach((l, i) => { const j = left[i]; if (l.kind[0] > 0.3) { looks[j] = l; from[j] = next[i]; } else left[i] = -1; });
    left = left.filter((j) => j >= 0);
  }
  return looks;
}

/** De cada versión, su imagen que más se parece: puede haber una en inglés y otra en español. */
function versions(all: [string, number][]) {
  const best = new Map<string, number>();
  for (const [id, sim] of all.sort((p, q) => q[1] - p[1])) if (!best.has(id) && best.size < 120) best.set(id, sim);
  return { ids: [...best.keys()], near: [...best.values()] };
}
/** Las ilustraciones más parecidas, cada una con todas las versiones que la llevan: primero las que más se parecen. */
function nearest(v: Float32Array, count = 6): ArtHit[] {
  const sims = prints.compare(v), out: ArtHit[] = [];
  while (out.length < count) {
    let at = -1, sim = -1;
    for (let i = 0; i < sims.length; i++) if (sims[i] > sim) { sim = sims[i]; at = i; }
    const top = blocks.find((b) => at >= b.from && at < b.from + b.n);
    if (!top) break;
    const k = at - top.from, a = top.arts[k * 2], z = top.arts[k * 2 + 1], all: [string, number][] = [];
    let other = -1;
    for (const b of blocks) for (let i = 0; i < b.n; i++) if (b.arts[i * 2] === a && b.arts[i * 2 + 1] === z) { const s = sims[b.from + i]; all.push([uuid(b, i), s]); if (b.es !== top.es && s > other) other = s; sims[b.from + i] = -2; }
    out.push({ sim, es: top.es, lead: sim - other, art: a.toString(16).padStart(8, "0") + z.toString(16).padStart(8, "0"), oracle: hex(top.oracles.subarray(k * 4, k * 4 + 4)), ...versions(all) });
  }
  return out;
}

const small = new OffscreenCanvas(189, 264), paint = small.getContext("2d")!;
/** Recorte de la carta ya recta, para enseñarla en la lista. */
async function crop(photo: Pixels, q: Quad): Promise<Blob> {
  const { width: w, height: h } = small, out = new ImageData(w, h);
  out.data.fill(255);
  straighten(photo, q, ALL, w, h, (c, i, v) => { out.data[i * 4 + c] = v; });
  paint.putImageData(out, 0, 0);
  return small.convertToBlob({ type: "image/jpeg", quality: 0.82 });
}
const close = async (photo: Pixels, l: Look, vec = l.vec, cut = true): Promise<CardRead> => ({ quad: l.quad, arts: nearest(vec), real: 1 - l.kind[2], border: l.border, crop: cut ? await crop(photo, l.quad) : new Blob() });

/** Lo que se lleva visto de la carta que está delante. Cada fotograma borroso falla de una manera distinta: sumados, aciertan. */
let sum: Float32Array | null = null;
function blend(v: Float32Array, fresh: boolean): Float32Array {
  if (sum && !fresh) { let dot = 0, size = 0; for (let d = 0; d < DIM; d++) { dot += sum[d] * v[d]; size += sum[d] * sum[d]; } if (dot / Math.sqrt(size) < 0.45) sum = null; } else sum = null;
  // Lo más reciente pesa más: la cámara suele ir enfocando.
  sum = sum ? sum.map((a, d) => a * 0.8 + v[d]) : v.slice();
  const size = Math.hypot(...sum);
  return sum.map((a) => a / size);
}
async function live(photo: Pixels, fresh: boolean, guide: Quad | null): Promise<{ spots: Spot[]; seen: CardRead | null }> {
  const spots = await spotsIn(photo, LIVE), one = main(spots, photo.width, photo.height);
  // Si no se distingue ninguna carta, se prueba justo donde se pide ponerla: el ojo aguanta mejor el desenfoque.
  const quad = one?.quad ?? guide;
  if (!quad) { sum = null; return { spots, seen: null }; }
  const [look] = await study(photo, [quad]);
  // Una mano o una caja también tienen esquinas: si el ojo no ve una carta, no la hay.
  if (look.kind[2] > (one ? 0.5 : 0.25)) { if (fresh) sum = null; return { spots, seen: null }; }
  return { spots, seen: await close(photo, look, blend(look.vec, fresh)) };
}

async function read(photo: Pixels, quad: Quad, strips: Region[]): Promise<Line[]> {
  const H = 48, ratio = strips.map(([u0, v0, u1, v1]) => ((u1 - u0) * 745) / ((v1 - v0) * 1040)), W = Math.floor(H * Math.max(...ratio)), n = W * H;
  const x = new Float32Array(strips.length * 3 * n);
  strips.forEach((r, k) => { const w = Math.min(W, Math.ceil(H * ratio[k])); straighten(photo, quad, r, w, H, (c, i, v) => { x[k * 3 * n + (2 - c) * n + Math.floor(i / w) * W + (i % w)] = v / 127.5 - 1; }); });
  const out = await text.run({ x: new ort.Tensor("float32", x, [strips.length, 3, H, W]) }), t = Object.values(out)[0], [, steps, size] = t.dims, p = t.data as Float32Array;
  return strips.map((_, k) => {
    let last = 0, s = "", sure = 0, m = 0;
    for (let i = 0; i < steps; i++) {
      const at = (k * steps + i) * size;
      let j = 0;
      for (let c = 1; c < size; c++) if (p[at + c] > p[at + j]) j = c;
      if (j && j !== last) { s += letters[j]; sure += p[at + j]; m++; }
      last = j;
    }
    return { text: s, sure: m ? sure / m : 0 };
  });
}
/** Lee las dos líneas de abajo a la izquierda: número y rareza, y edición e idioma. */
async function readBottom(photo: Pixels, quad: Quad, search: boolean): Promise<Line[]> {
  const lines = await read(photo, quad, LINES);
  if (search) for (const strip of SEARCH) {
    const { code, number } = readPrinted(lines);
    if (code && number) break;
    lines.push(...await read(photo, quad, [strip]));
  }
  return lines;
}

const port = self as unknown as { postMessage: (m: FromWorker, move?: Transferable[]) => void; onmessage: (e: MessageEvent<ToWorker>) => void };
/** La última foto en la que se han buscado cartas. */
let shot: { of: number; pixels: Pixels } | null = null;
let queue: Promise<unknown> = Promise.resolve();
port.onmessage = ({ data }) => {
  const { id } = data;
  queue = queue.then(async () => {
    try {
      if ("load" in data) port.postMessage({ id, ready: await load(data.load) });
      else if ("live" in data) port.postMessage({ id, ...await live(pixels(data.live), data.fresh, data.guide), photo: data.live }, [data.live]);
      else if ("find" in data) { shot = { of: id, pixels: pixels(data.find) }; port.postMessage({ id, found: await findAll(shot.pixels), photo: data.find }, [data.find]); }
      else if ("quads" in data) {
        const photo = shot, cards: CardRead[] = [];
        if (photo?.of !== data.of) throw new Error("Esa foto ya no está.");
        for (const l of data.quads.length ? await study(photo.pixels, data.quads) : []) cards.push(await close(photo.pixels, l, l.vec, data.crop));
        port.postMessage({ id, cards });
      } else {
        const own = "kind" in data ? data.kind : data.print, photo = pixels(own);
        own.close();
        port.postMessage({ id, lines: "kind" in data ? await read(photo, data.quad, KINDS) : await readBottom(photo, data.quad, data.search) });
      }
    } catch (e) {
      port.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
    }
  });
};
