// Reconoce la carta dentro del dispositivo, en un hilo aparte para que la pantalla no se pare. La foto no sale de aquí.
import * as ort from "onnxruntime-web/wasm";
import { around, flip, looksLikeCard, orderCorners, straighten, type Pixels, type Quad, type Region } from "./geometry";
import { known, readPrinted, type ArtHit, type Line, type ScanResult } from "./match";

/** Hay dos hilos con este mismo código: uno busca los bordes y el otro mira la carta. Así, mientras uno termina, el otro ya está con el fotograma siguiente. */
export type ToWorker = { id: number; load: Record<string, ArrayBuffer> } | { id: number; find: ImageBitmap } | { id: number; read: ImageBitmap; quad: Quad; /** Una sola carta: también se lee lo impreso y se prueba del revés. */ full: boolean; /** Si lo impreso no está donde debería, se busca alrededor. Tarda más. */ search: boolean } | { id: number; print: ImageBitmap; quad: Quad };
export type FromWorker = { id: number; error: string } | { id: number; ready: number } | { id: number; edges: Edges; photo: ImageBitmap } | { id: number; card: CardRead } | { id: number; lines: Line[] };
export interface Edges { /** null: no se ve ninguna carta entera. */ quad: Quad | null; score: number; /** Lo que más se parece a una carta, aunque no esté claro. Sirve para volver a mirar más centrado. */ hint: Quad | null }
export type CardRead = Omit<Extract<ScanResult, { found: true }>, "found" | "score">;

ort.env.wasm.numThreads = 1; // GitHub Pages no permite repartir el trabajo entre varios hilos
const RATIO = 16 / 9, SIDE = 640, RAW = 256, DIM = 160, ART = [320, 448] as const, ROW = 16 + 8 + DIM, ALL: Region = [0, 0, 1, 1];
const LINES: Region[] = [[26 / 745, 962 / 1040, 298 / 745, 995.3 / 1040], [26 / 745, 992 / 1040, 298 / 745, 1029 / 1040]];
/** Lo impreso son dos líneas muy finas: con las esquinas un poco desviadas se quedan fuera. Estas tiras de una línea de alto las encuentran más arriba o más abajo, empezando por donde es más fácil que estén. */
const SEARCH: Region[] = [-0.009, 0.009, -0.027, 0.027, -0.045].map((d) => [0.01, 0.926 + d, 0.28, 0.958 + d]);
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
/** Por debajo de esto, el localizador no está viendo una carta. */
const MIN_CORNERS = 0;

let corners: ort.InferenceSession, art: ort.InferenceSession, text: ort.InferenceSession, letters: string[], axes: Float32Array;
interface Block { es: boolean; n: number; ids: Uint8Array; arts: Uint32Array; vecs: Int8Array; norm: Float32Array }
let blocks: Block[] = [];

/** Cada archivo lleva seguidos los identificadores, las ilustraciones y los valores de todas sus cartas. */
function block(buf: ArrayBuffer, es: boolean): Block {
  const n = buf.byteLength / ROW, vecs = new Int8Array(buf, n * 24, n * DIM), norm = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++) { let s = 0; for (let d = 0; d < DIM; d++, p++) s += vecs[p] * vecs[p]; norm[i] = 1 / Math.sqrt(s || 1); }
  return { es, n, ids: new Uint8Array(buf, 0, n * 16), arts: new Uint32Array(buf.slice(n * 16, n * 24)), vecs, norm };
}
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
function uuid(b: Block, i: number) {
  const h = Array.from(b.ids.subarray(i * 16, i * 16 + 16), (v) => HEX[v]).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function load(files: Record<string, ArrayBuffer>) {
  ort.env.wasm.wasmBinary = await new Response(new Blob([files["motor.dat"]]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const open = (name: string) => ort.InferenceSession.create(new Uint8Array(files[name]), { executionProviders: ["wasm"] });
  if (files["bordes.onnx"]) { corners = await open("bordes.onnx"); return 0; }
  art = await open("ilustracion.onnx");
  text = await open("texto.onnx");
  letters = ["", ...JSON.parse(new TextDecoder().decode(files["letras.json"])) as string[], " "];
  axes = new Float32Array(files["ejes.bin"]);
  // Las cartas en español van aparte: cambia el texto y el modelo se fija mucho en él.
  blocks = Object.keys(files).filter((n) => /^(cartas|nuevas).*\.bin$/.test(n) && files[n].byteLength).map((n) => block(files[n], n.includes("-es")));
  return blocks.reduce((n, b) => n + b.n, 0);
}

const canvas = new OffscreenCanvas(1, 1), ctx = canvas.getContext("2d", { willReadFrequently: true })!;
function draw(photo: ImageBitmap, w: number, h: number, fit?: { x: number; y: number; w: number; h: number }): Pixels {
  canvas.width = w; canvas.height = h;
  ctx.imageSmoothingQuality = "high";
  if (fit) { ctx.fillStyle = "rgb(114 114 114)"; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(photo, fit?.x ?? 0, fit?.y ?? 0, fit?.w ?? w, fit?.h ?? h);
  return ctx.getImageData(0, 0, w, h);
}

/** Busca las cuatro esquinas. El modelo espera fotos altas y estrechas, como las de un móvil: a las demás se les añade margen. */
async function findCorners(photo: ImageBitmap): Promise<{ quad: Quad; score: number }> {
  const { width: W, height: H } = photo, w = Math.max(W, H / RATIO), h = Math.max(H, W * RATIO), ox = (w - W) / 2, oy = (h - H) / 2;
  const px = draw(photo, SIDE, SIDE, { x: (ox / w) * SIDE, y: (oy / h) * SIDE, w: (W / w) * SIDE, h: (H / h) * SIDE }).data, n = SIDE * SIDE, x = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { x[i] = px[i * 4] / 255; x[n + i] = px[i * 4 + 1] / 255; x[2 * n + i] = px[i * 4 + 2] / 255; }
  const out = await corners.run({ image: new ort.Tensor("float32", x, [1, 3, SIDE, SIDE]) });
  const scores = out.scores.data as Float32Array, points = out.keypoints.data as Float32Array;
  let j = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[j]) j = i;
  return { quad: orderCorners([0, 1, 2, 3].map((k) => [points[j * 8 + k * 2] * w - ox, points[j * 8 + k * 2 + 1] * h - oy])), score: scores[j] };
}

async function describe(img: Pixels, quad: Quad): Promise<Float32Array> {
  const [w, h] = ART, n = w * h, x = new Float32Array(3 * n);
  straighten(img, quad, ALL, w, h, (c, i, v) => { x[c * n + i] = (v / 255 - MEAN[c]) / STD[c]; });
  const out = await art.run({ input: new ort.Tensor("float32", x, [1, 3, h, w]) }), raw = out.embedding.data as Float32Array, v = new Float32Array(DIM);
  // El modelo da 256 números; el índice guarda los 160 que más distinguen, que aciertan igual y ocupan menos.
  for (let i = 0, p = 0; i < RAW; i++) for (let d = 0; d < DIM; d++, p++) v[d] += raw[i] * axes[p];
  const size = 1 / Math.hypot(...v);
  return v.map((a) => a * size);
}

/** Las ilustraciones más parecidas, cada una con todas las versiones que la llevan. */
function nearest(v: Float32Array, count = 5): ArtHit[] {
  const sims = blocks.map((b) => {
    const s = new Float32Array(b.n), { vecs } = b;
    for (let i = 0, p = 0; i < b.n; i++, p += DIM) { let t = 0; for (let d = 0; d < DIM; d += 4) t += vecs[p + d] * v[d] + vecs[p + d + 1] * v[d + 1] + vecs[p + d + 2] * v[d + 2] + vecs[p + d + 3] * v[d + 3]; s[i] = t * b.norm[i]; }
    return s;
  });
  const out: ArtHit[] = [];
  while (out.length < count) {
    let k = 0, at = 0, sim = -1;
    sims.forEach((s, j) => { for (let i = 0; i < s.length; i++) if (s[i] > sim) { sim = s[i]; k = j; at = i; } });
    if (sim < 0) break;
    const a = blocks[k].arts[at * 2], z = blocks[k].arts[at * 2 + 1], ids = new Set<string>();
    blocks.forEach((b, j) => { for (let i = 0; i < b.n; i++) if (b.arts[i * 2] === a && b.arts[i * 2 + 1] === z) { ids.add(uuid(b, i)); sims[j][i] = -1; } });
    out.push({ sim, es: blocks[k].es, ids: [...ids].slice(0, 120) });
  }
  return out;
}

async function read(photo: ImageBitmap, quad: Quad, strips: Region[]): Promise<Line[]> {
  // Solo se copia la esquina donde está el texto: con la foto entera se iba más tiempo en copiarla que en leerla.
  const [bx, by, bw, bh] = around(quad, [strips[0][0], strips[0][1], strips[0][2], strips[strips.length - 1][3]], photo.width, photo.height);
  if (bw < 8 || bh < 4) return strips.map(() => ({ text: "", sure: 0 }));
  canvas.width = bw; canvas.height = bh; ctx.drawImage(photo, bx, by, bw, bh, 0, 0, bw, bh);
  const img = ctx.getImageData(0, 0, bw, bh), near = quad.map(([px, py]) => [px - bx, py - by]) as Quad, H = 48, ratio = strips.map(([u0, v0, u1, v1]) => ((u1 - u0) * 745) / ((v1 - v0) * 1040)), W = Math.floor(H * Math.max(...ratio)), n = W * H;
  const x = new Float32Array(strips.length * 3 * n);
  strips.forEach((r, k) => { const w = Math.min(W, Math.ceil(H * ratio[k])); straighten(img, near, r, w, H, (c, i, v) => { x[k * 3 * n + (2 - c) * n + Math.floor(i / w) * W + (i % w)] = v / 127.5 - 1; }); });
  const out = await text.run({ x: new ort.Tensor("float32", x, [strips.length, 3, H, W]) }), t = Object.values(out)[0], [, steps, size] = t.dims, p = t.data as Float32Array;
  return strips.map((_, k) => {
    let last = 0, s = "", sum = 0, m = 0;
    for (let i = 0; i < steps; i++) {
      const at = (k * steps + i) * size;
      let j = 0;
      for (let c = 1; c < size; c++) if (p[at + c] > p[at + j]) j = c;
      if (j && j !== last) { s += letters[j]; sum += p[at + j]; m++; }
      last = j;
    }
    return { text: s, sure: m ? sum / m : 0 };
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

/** Recorte de la carta ya recta, para enseñarla en la lista. */
async function crop(img: Pixels, quad: Quad): Promise<Blob> {
  const w = 189, h = 264, out = new ImageData(w, h);
  out.data.fill(255);
  straighten(img, quad, ALL, w, h, (c, i, v) => { out.data[i * 4 + c] = v; });
  canvas.width = w; canvas.height = h; ctx.putImageData(out, 0, 0);
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 });
}

async function find(photo: ImageBitmap): Promise<Edges> {
  const { quad, score } = await findCorners(photo);
  const hint = looksLikeCard(quad, photo.width, photo.height) ? quad : null;
  return { quad: score >= MIN_CORNERS ? hint : null, score, hint };
}
async function look(photo: ImageBitmap, quad: Quad, full: boolean, search: boolean): Promise<CardRead> {
  const t0 = performance.now();
  // Para la ilustración basta una copia de unos 1.000 puntos de ancho; el texto se lee en la foto entera.
  const k = Math.min(1, 1000 / Math.min(photo.width, photo.height)), img = draw(photo, Math.round(photo.width * k), Math.round(photo.height * k)), small = quad.map(([x, y]) => [x * k, y * k]) as Quad;
  let q = quad, flat = small, arts = nearest(await describe(img, small));
  // Del revés solo se prueba si del derecho no se parece a nada.
  if (full && arts[0].sim < 0.6) { const back = nearest(await describe(img, flip(small))); if (back[0].sim > arts[0].sim) { arts = back; q = flip(quad); flat = flip(small); } }
  const t1 = performance.now(), lines = full ? await readBottom(photo, q, search && known(arts) && arts[0].ids.length > 1) : [], t2 = performance.now();
  return { quad: q, arts, lines, crop: await crop(img, flat), ms: [t1 - t0, t2 - t1].map(Math.round) };
}

const port = self as unknown as { postMessage: (m: FromWorker, move?: Transferable[]) => void; onmessage: (e: MessageEvent<ToWorker>) => void };
let queue: Promise<unknown> = Promise.resolve();
port.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      if ("load" in data) port.postMessage({ id: data.id, ready: await load(data.load) });
      else if ("find" in data) port.postMessage({ id: data.id, edges: await find(data.find), photo: data.find }, [data.find]);
      else if ("read" in data) { const card = await look(data.read, data.quad, data.full, data.search); data.read.close(); port.postMessage({ id: data.id, card }); }
      else { const lines = await readBottom(data.print, data.quad, true); data.print.close(); port.postMessage({ id: data.id, lines }); }
    } catch (e) {
      port.postMessage({ id: data.id, error: e instanceof Error ? e.message : String(e) });
    }
  });
};
