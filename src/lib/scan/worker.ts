// Reconoce las cartas dentro del dispositivo, en hilos aparte para que la pantalla no se pare. La foto no sale de aquí.
import * as ort from "onnxruntime-web/wasm";
import { around, best, flip, main, onPhoto, sizeOf, straighten, type Pixels, type Quad, type Region, type Spot } from "./geometry";
import { readPrinted, type ArtHit, type Line } from "./match";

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
  /** Cuáles son las de esos sitios. «crop»: con su recorte, para la lista. */
  | { read: ImageBitmap; quads: Quad[]; crop: boolean }
  /** Las dos líneas de abajo a la izquierda. «search»: si no están en su sitio, buscarlas alrededor. */
  | { print: ImageBitmap; quad: Quad; search: boolean });
export type FromWorker = { id: number } & (
  | { error: string } | { ready: number }
  | { spots: Spot[]; seen: CardRead | null; photo: ImageBitmap }
  | { found: Spot[]; photo: ImageBitmap }
  | { cards: CardRead[]; photo: ImageBitmap }
  | { lines: Line[] });
export interface CardRead {
  /** Esquinas afinadas. */ quad: Quad;
  /** Lo más parecido, sumando los fotogramas de la misma carta si es vídeo. */ arts: ArtHit[];
  /** Cuánto se parece el hueco a una carta, de 0 a 1. */ real: number;
  /** La carta recortada y recta, para enseñarla en la lista. Vacía si no se ha pedido. */ crop: Blob;
}

ort.env.wasm.numThreads = 1; // GitHub Pages no permite repartir el trabajo entre varios hilos
ort.env.logLevel = "error";
/** Lo que mira el ojo: la carta recta con un poco de alrededor, para poder corregir las esquinas. */
const EYE_W = 160, EYE_H = 224, MX = 0.06, MY = (1 - ((1 - 2 * MX) * EYE_W * 88) / 63 / EYE_H) / 2, AROUND: Region = [-MX / (1 - 2 * MX), -MY / (1 - 2 * MY), 1 + MX / (1 - 2 * MX), 1 + MY / (1 - 2 * MY)];
const DIM = 128, ROW = 16 + 8 + 4 + DIM, CELL = 8, ALL: Region = [0, 0, 1, 1];
/** Puntos de la imagen donde se buscan las cartas: con una basta menos que con una página entera. */
const LIVE = 110_000, WIDE = 200_000;
/** Nota a partir de la cual hay una carta. */
const SEEN = 0.3;
const LINES: Region[] = [[26 / 745, 962 / 1040, 298 / 745, 995.3 / 1040], [26 / 745, 992 / 1040, 298 / 745, 1029 / 1040]];
/** Lo impreso son dos líneas muy finas: con las esquinas un poco desviadas se quedan fuera. Estas tiras de una línea de alto las encuentran más arriba o más abajo, empezando por donde es más fácil que estén. */
const SEARCH: Region[] = [-0.009, 0.009, -0.027, 0.027, -0.045].map((d) => [0.01, 0.926 + d, 0.28, 0.958 + d]);

let finder: ort.InferenceSession, eye: ort.InferenceSession, text: ort.InferenceSession, letters: string[];
interface Block { es: boolean; n: number; ids: Uint8Array; arts: Uint32Array; oracles: Uint8Array; vecs: Int8Array; norm: Float32Array; sims: Float32Array }
let blocks: Block[] = [];

/** Cada archivo lleva seguidos los identificadores, las ilustraciones, a qué carta corresponden y los valores de todas sus imágenes. */
function block(buf: ArrayBuffer, es: boolean): Block {
  const n = buf.byteLength / ROW, vecs = new Int8Array(buf, n * 28, n * DIM), norm = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++) { let s = 0; for (let d = 0; d < DIM; d++, p++) s += vecs[p] * vecs[p]; norm[i] = 1 / Math.sqrt(s || 1); }
  return { es, n, ids: new Uint8Array(buf, 0, n * 16), arts: new Uint32Array(buf.slice(n * 16, n * 24)), oracles: new Uint8Array(buf, n * 24, n * 4), vecs, norm, sims: new Float32Array(n) };
}
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0")), hex = (b: Uint8Array) => Array.from(b, (v) => HEX[v]).join("");
function uuid(b: Block, i: number) { const h = hex(b.ids.subarray(i * 16, i * 16 + 16)); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; }

async function load(files: Record<string, ArrayBuffer>) {
  ort.env.wasm.wasmBinary = await new Response(new Blob([files["motor.dat"]]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const open = (name: string) => ort.InferenceSession.create(new Uint8Array(files[name]), { executionProviders: ["wasm"] });
  if (files["texto.onnx"]) { text = await open("texto.onnx"); letters = ["", ...JSON.parse(new TextDecoder().decode(files["letras.json"])) as string[], " "]; return 0; }
  [finder, eye] = [await open("busca.onnx"), await open("ojo.onnx")];
  // Las cartas en español van aparte.
  blocks = Object.keys(files).filter((n) => /^(indice|nuevas).*\.bin$/.test(n) && files[n].byteLength).map((n) => block(files[n], n.includes("-es")));
  return blocks.reduce((n, b) => n + b.n, 0);
}

const canvas = new OffscreenCanvas(1, 1), ctx = canvas.getContext("2d", { willReadFrequently: true })!;
/** Copia un trozo de la foto al tamaño que haga falta. Lo que se sale queda negro. */
function piece(photo: ImageBitmap, x: number, y: number, w: number, h: number, W: number, H: number): Pixels {
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } else ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, x, y, w, h, 0, 0, W, H);
  return ctx.getImageData(0, 0, W, H);
}

/** Busca las cartas en un trozo de la foto. */
async function spotsIn(photo: ImageBitmap, points: number, [x, y, w, h]: number[] = [0, 0, photo.width, photo.height]): Promise<Spot[]> {
  const k = Math.sqrt(points / (w * h)), W = Math.max(160, Math.round((w * k) / 32) * 32), H = Math.max(160, Math.round((h * k) / 32) * 32), px = piece(photo, x, y, w, h, W, H).data, n = W * H, t = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { t[i] = px[i * 4]; t[n + i] = px[i * 4 + 1]; t[2 * n + i] = px[i * 4 + 2]; }
  const out = await finder.run({ x: new ort.Tensor("float32", t, [1, 3, H, W]) }), note = out.nota.data as Float32Array, at = out.esquinas.data as Float32Array, cols = W / CELL, cells = note.length, l: Spot[] = [];
  for (let c = 0; c < cells; c++) {
    if (note[c] < SEEN) continue;
    const ox = ((c % cols) + 0.5) * CELL, oy = (Math.floor(c / cols) + 0.5) * CELL;
    l.push({ score: note[c], quad: [0, 1, 2, 3].map((i) => [x + ((ox + at[2 * i * cells + c]) * w) / W, y + ((oy + at[(2 * i + 1) * cells + c]) * h) / H]) as Quad });
  }
  return best(l);
}
/** Todas las cartas de una foto. Si salen pequeñas, se vuelve a mirar por trozos, más de cerca. */
async function findAll(photo: ImageBitmap): Promise<Spot[]> {
  const { width: w, height: h } = photo, first = await spotsIn(photo, WIDE), size = first.map((s) => sizeOf(s.quad)[0]).sort((a, b) => a - b)[first.length >> 1] ?? 0, seen = size * Math.sqrt(WIDE / (w * h));
  if (!first.length || seen > 62) return first;
  const l = [...first], tw = w * 0.56, th = h * 0.56;
  for (const x of [0, w - tw]) for (const y of [0, h - th]) for (const s of await spotsIn(photo, WIDE, [x, y, tw, th])) {
    // Las que corta el borde del trozo se ven enteras en otro.
    if (s.quad.every(([a, b]) => a > x + (x ? tw * 0.01 : -tw) && a < x + tw + (x ? tw : -tw * 0.01) && b > y + (y ? th * 0.01 : -th) && b < y + th + (y ? th : -th * 0.01))) l.push({ ...s, score: s.score + 0.02 });
  }
  return best(l);
}

interface Look { quad: Quad; vec: Float32Array; kind: number[] }
/** La huella de cada carta, sus esquinas corregidas y si está del derecho. */
async function eyes(photo: ImageBitmap, quads: Quad[]): Promise<Look[]> {
  const n = EYE_W * EYE_H, x = new Float32Array(quads.length * 3 * n);
  quads.forEach((q, j) => {
    // Primero se reduce con cuidado y luego se endereza: así no aparecen puntos sueltos en las fotos grandes.
    const [bx, by, bw, bh] = around(q, AROUND, photo.width, photo.height), k = Math.min(1, (EYE_W * 1.5) / sizeOf(q)[0]);
    if (bw < 4 || bh < 4) return;
    const W = Math.max(4, Math.round(bw * k)), H = Math.max(4, Math.round(bh * k));
    straighten(piece(photo, bx, by, bw, bh, W, H), q.map(([a, b]) => [((a - bx) * W) / bw, ((b - by) * H) / bh]) as Quad, AROUND, EYE_W, EYE_H, (c, i, v) => { x[(j * 3 + c) * n + i] = v; });
  });
  const out = await eye.run({ x: new ort.Tensor("float32", x, [quads.length, 3, EYE_H, EYE_W]) }), vec = out.huella.data as Float32Array, at = out.esquinas.data as Float32Array, kind = out.tipo.data as Float32Array;
  return quads.map((q, j) => {
    const card = [0, 1, 2, 3].map((i) => [(at[j * 8 + i * 2] - MX) / (1 - 2 * MX), (at[j * 8 + i * 2 + 1] - MY) / (1 - 2 * MY)]), e = Array.from(kind.subarray(j * 3, j * 3 + 3), Math.exp), all = e[0] + e[1] + e[2];
    return { quad: onPhoto(q, card), vec: vec.slice(j * DIM, (j + 1) * DIM), kind: e.map((v) => v / all) };
  });
}
/** Cuánto se ha movido la esquina que más, en anchos de carta. */
const moved = (a: Quad, b: Quad) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]))) / sizeOf(b)[0];
/** Mira cada carta y, si las esquinas no estaban bien puestas o está del revés, la vuelve a mirar. */
async function study(photo: ImageBitmap, quads: Quad[]): Promise<Look[]> {
  const looks = await eyes(photo, quads), again = looks.flatMap((l, j) => (l.kind[1] > 0.5 ? [{ j, q: flip(quads[j]) }] : l.kind[2] < 0.5 && moved(l.quad, quads[j]) > 0.022 ? [{ j, q: l.quad }] : []));
  if (again.length) (await eyes(photo, again.map((a) => a.q))).forEach((l, i) => { if (l.kind[0] > 0.3) looks[again[i].j] = l; });
  return looks;
}

/** Las ilustraciones más parecidas, cada una con todas las versiones que la llevan: primero las que más se parecen. */
function nearest(v: Float32Array, count = 6): ArtHit[] {
  for (const { n, vecs, norm, sims } of blocks) for (let i = 0, p = 0; i < n; i++) {
    let t = 0;
    for (const end = p + DIM; p < end; p += 8) { const d = p & 127; t += vecs[p] * v[d] + vecs[p + 1] * v[d + 1] + vecs[p + 2] * v[d + 2] + vecs[p + 3] * v[d + 3] + vecs[p + 4] * v[d + 4] + vecs[p + 5] * v[d + 5] + vecs[p + 6] * v[d + 6] + vecs[p + 7] * v[d + 7]; }
    sims[i] = t * norm[i];
  }
  const out: ArtHit[] = [];
  while (out.length < count) {
    let k = -1, at = 0, sim = -1;
    blocks.forEach((b, j) => { const s = b.sims; for (let i = 0; i < b.n; i++) if (s[i] > sim) { sim = s[i]; k = j; at = i; } });
    if (k < 0) break;
    const a = blocks[k].arts[at * 2], z = blocks[k].arts[at * 2 + 1], all: [string, number][] = [], top = blocks[k];
    for (const b of blocks) for (let i = 0; i < b.n; i++) if (b.arts[i * 2] === a && b.arts[i * 2 + 1] === z) { all.push([uuid(b, i), b.sims[i]]); b.sims[i] = -2; }
    out.push({ sim, es: top.es, art: a.toString(16).padStart(8, "0") + z.toString(16).padStart(8, "0"), oracle: hex(top.oracles.subarray(at * 4, at * 4 + 4)), ids: [...new Set(all.sort((p, q) => q[1] - p[1]).map((p) => p[0]))].slice(0, 120) });
  }
  return out;
}

/** Recorte de la carta ya recta, para enseñarla en la lista. */
async function crop(photo: ImageBitmap, q: Quad): Promise<Blob> {
  const w = 189, h = 264, out = new ImageData(w, h), [bx, by, bw, bh] = around(q, ALL, photo.width, photo.height), k = Math.min(1, (w * 1.4) / sizeOf(q)[0]), W = Math.max(4, Math.round(bw * k)), H = Math.max(4, Math.round(bh * k));
  out.data.fill(255);
  if (bw > 3 && bh > 3) straighten(piece(photo, bx, by, bw, bh, W, H), q.map(([a, b]) => [((a - bx) * W) / bw, ((b - by) * H) / bh]) as Quad, ALL, w, h, (c, i, v) => { out.data[i * 4 + c] = v; });
  canvas.width = w; canvas.height = h; ctx.putImageData(out, 0, 0);
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.82 });
}
const close = async (photo: ImageBitmap, l: Look, vec = l.vec, cut = true): Promise<CardRead> => ({ quad: l.quad, arts: nearest(vec), real: 1 - l.kind[2], crop: cut ? await crop(photo, l.quad) : new Blob() });

/** Lo que se lleva visto de la carta que está delante. Cada fotograma borroso falla de una manera distinta: sumados, aciertan. */
let sum: Float32Array | null = null;
function blend(v: Float32Array, fresh: boolean): Float32Array {
  if (sum && !fresh) { let dot = 0, size = 0; for (let d = 0; d < DIM; d++) { dot += sum[d] * v[d]; size += sum[d] * sum[d]; } if (dot / Math.sqrt(size) < 0.45) sum = null; } else sum = null;
  // Lo más reciente pesa más: la cámara suele ir enfocando.
  sum = sum ? sum.map((a, d) => a * 0.8 + v[d]) : v.slice();
  const size = Math.hypot(...sum);
  return sum.map((a) => a / size);
}
async function live(photo: ImageBitmap, fresh: boolean, guide: Quad | null): Promise<{ spots: Spot[]; seen: CardRead | null }> {
  const spots = await spotsIn(photo, LIVE), one = main(spots, photo.width, photo.height);
  // Si no se distingue ninguna carta, se prueba justo donde se pide ponerla: el ojo aguanta mejor el desenfoque.
  const quad = one?.quad ?? guide;
  if (!quad) { sum = null; return { spots, seen: null }; }
  const [look] = await study(photo, [quad]);
  if (!one && look.kind[2] > 0.25) { if (fresh) sum = null; return { spots, seen: null }; }
  return { spots, seen: await close(photo, look, blend(look.vec, fresh)) };
}

async function read(photo: ImageBitmap, quad: Quad, strips: Region[]): Promise<Line[]> {
  // Solo se copia la esquina donde está el texto: con la foto entera se iba más tiempo en copiarla que en leerla.
  const [bx, by, bw, bh] = around(quad, [strips[0][0], strips[0][1], strips[0][2], strips[strips.length - 1][3]], photo.width, photo.height);
  if (bw < 8 || bh < 4) return strips.map(() => ({ text: "", sure: 0 }));
  const img = piece(photo, bx, by, bw, bh, bw, bh), near = quad.map(([px, py]) => [px - bx, py - by]) as Quad, H = 48, ratio = strips.map(([u0, v0, u1, v1]) => ((u1 - u0) * 745) / ((v1 - v0) * 1040)), W = Math.floor(H * Math.max(...ratio)), n = W * H;
  const x = new Float32Array(strips.length * 3 * n);
  strips.forEach((r, k) => { const w = Math.min(W, Math.ceil(H * ratio[k])); straighten(img, near, r, w, H, (c, i, v) => { x[k * 3 * n + (2 - c) * n + Math.floor(i / w) * W + (i % w)] = v / 127.5 - 1; }); });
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
async function readBottom(photo: ImageBitmap, quad: Quad, search: boolean): Promise<Line[]> {
  const lines = await read(photo, quad, LINES);
  if (search) for (const strip of SEARCH) {
    const { code, number } = readPrinted(lines);
    if (code && number) break;
    lines.push(...await read(photo, quad, [strip]));
  }
  return lines;
}

const port = self as unknown as { postMessage: (m: FromWorker, move?: Transferable[]) => void; onmessage: (e: MessageEvent<ToWorker>) => void };
let queue: Promise<unknown> = Promise.resolve();
port.onmessage = ({ data }) => {
  const { id } = data;
  queue = queue.then(async () => {
    try {
      if ("load" in data) port.postMessage({ id, ready: await load(data.load) });
      else if ("live" in data) port.postMessage({ id, ...await live(data.live, data.fresh, data.guide), photo: data.live }, [data.live]);
      else if ("find" in data) port.postMessage({ id, found: await findAll(data.find), photo: data.find }, [data.find]);
      else if ("read" in data) { const cards: CardRead[] = []; for (const l of data.quads.length ? await study(data.read, data.quads) : []) cards.push(await close(data.read, l, l.vec, data.crop)); port.postMessage({ id, cards, photo: data.read }, [data.read]); }
      else { const lines = await readBottom(data.print, data.quad, data.search); data.print.close(); port.postMessage({ id, lines }); }
    } catch (e) {
      port.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
    }
  });
};
