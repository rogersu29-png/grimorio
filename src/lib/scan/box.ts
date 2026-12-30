// Varias cartas en una foto: dónde está cada una, cuáles tiene el usuario y cuánto cuestan las que le faltan. Sin cámara, ni red, ni pantalla.
import type { Quad } from "./geometry.ts";

export interface Spot { quad: Quad; score: number }
/** Mira un trozo de la foto, dado por su centro y su tamaño. Devuelve lo que más se parece a una carta, en puntos de la foto. */
export type LookAt = (x: number, y: number, w: number, h: number) => Promise<Spot | null>;

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const centre = (q: Quad): [number, number] => [q.reduce((n, p) => n + p[0], 0) / 4, q.reduce((n, p) => n + p[1], 0) / 4];
export const sizeOf = (q: Quad): [number, number] => [(dist(q[0], q[1]) + dist(q[3], q[2])) / 2, (dist(q[1], q[2]) + dist(q[0], q[3])) / 2];
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Cuánto se mira alrededor de donde debería estar la carta. */
const ROOM = 1.45;
/** Con esta nota, los bordes están bien puestos y sirven para saber dónde están las demás. */
export const GOOD = 2.2;
/** Trozos que se miran como mucho en una foto. Cada uno cuesta alrededor de medio segundo. */
const LIMIT = 48;
/** Parte de la foto que ocupa la rejilla de la cámara. */
export const FILL = 0.92;

/** ¿Se pisan estas dos cartas? «by» es cuánto se tienen que separar, en tamaños de carta. */
export function overlap(a: Quad, b: Quad, by = 0.88): boolean {
  const [ax, ay] = centre(a), [bx, by_] = centre(b), [w, h] = sizeOf(b), u = [(b[1][0] - b[0][0]) / w, (b[1][1] - b[0][1]) / w], v = [(b[3][0] - b[0][0]) / h, (b[3][1] - b[0][1]) / h];
  return Math.abs((ax - bx) * u[0] + (ay - by_) * u[1]) / w < by && Math.abs((ax - bx) * v[0] + (ay - by_) * v[1]) / h < by;
}

/** Hace los trabajos de «n» en «n». */
async function together<T>(jobs: (() => Promise<T>)[], n: number, done: (r: T) => void) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => { while (next < jobs.length) done(await jobs[next++]()); }));
}

type Cell = `${number},${number}`;
const cell = (r: number, c: number): Cell => `${r},${c}`;
const at = (k: Cell) => k.split(",").map(Number) as [number, number];
/** Lados de la carta como flechas: hacia la derecha y hacia abajo. */
const sides = (q: Quad) => [[1, 0, 2, 3], [3, 0, 2, 1]].map(([a, b, c, d]) => [0, 1].map((i) => (q[a][i] - q[b][i] + q[c][i] - q[d][i]) / 2));
const widthOf = (l: Iterable<Spot>) => median([...l].map((s) => sizeOf(s.quad)[0]));
const heightOf = (l: Iterable<Spot>) => median([...l].map((s) => sizeOf(s.quad)[1]));

/** Fila y columna de cada carta según su sitio, de vecina en vecina desde la más clara. Las que no encajan en la rejilla no salen. */
export function arrange(l: Spot[]): Map<Cell, Spot> {
  const out = new Map<Cell, Spot>();
  if (!l.length) return out;
  const first = l.reduce((a, b) => (b.score > a.score ? b : a)), [u, v] = [0, 1].map((k) => [0, 1].map((i) => median(l.map((s) => sides(s.quad)[k][i])) * (k ? 1.04 : 1.05))), det = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(det) < 1e-6) return out;
  let rest = l.filter((s) => s !== first);
  const queue: Cell[] = [cell(0, 0)];
  out.set(queue[0], first);
  while (queue.length) {
    const k = queue.shift()!, [r, c] = at(k), o = centre(out.get(k)!.quad);
    for (const s of [...rest]) {
      const p = centre(s.quad), dx = p[0] - o[0], dy = p[1] - o[1], x = (dx * v[1] - dy * v[0]) / det, y = (dy * u[0] - dx * u[1]) / det, cx = Math.round(x), cy = Math.round(y);
      if (Math.abs(cx) + Math.abs(cy) !== 1 || Math.abs(x - cx) > 0.35 || Math.abs(y - cy) > 0.35) continue;
      const to = cell(r + cy, c + cx), old = out.get(to);
      rest = rest.filter((z) => z !== s);
      if (!old) queue.push(to);
      if (!old || s.score > old.score) out.set(to, s);
    }
  }
  return out;
}

type Matrix = number[];
const apply = (m: Matrix, x: number, y: number): [number, number] => { const k = 1 / (m[6] * x + m[7] * y + 1); return [(m[0] * x + m[1] * y + m[2]) * k, (m[3] * x + m[4] * y + m[5]) * k]; };
/** Transformación en perspectiva que mejor lleva unos puntos a otros. null si no hay solución. */
function fitPoints(from: number[][], to: number[][]): Matrix | null {
  const A = Array.from({ length: 8 }, () => new Array<number>(9).fill(0));
  from.forEach(([x, y], n) => { for (const [i, row] of [[0, [x, y, 1, 0, 0, 0, -to[n][0] * x, -to[n][0] * y]], [1, [0, 0, 0, x, y, 1, -to[n][1] * x, -to[n][1] * y]]] as [number, number[]][]) for (let a = 0; a < 8; a++) { for (let b = 0; b < 8; b++) A[a][b] += row[a] * row[b]; A[a][8] += row[a] * to[n][i]; } });
  for (let i = 0; i < 8; i++) {
    let p = i;
    for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (Math.abs(A[p][i]) < 1e-9) return null;
    [A[i], A[p]] = [A[p], A[i]];
    for (let r = 0; r < 8; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let c = i; c < 9; c++) A[r][c] -= k * A[i][c]; }
  }
  return A.map((r, i) => r[8] / r[i]);
}

/** Rejilla común de todas las cartas. «off» es cuánto se separan de ella, en anchos de carta. */
export interface Lattice { quad: (r: number, c: number) => Quad; off: number }
/** En una página, las cartas están alineadas: con las bien vistas se saben las esquinas de todas, también las de las dudosas. */
export function lattice(cells: Map<Cell, Spot>): Lattice | null {
  const l = [...cells].sort((a, b) => b[1].score - a[1].score).slice(0, 14), scale = 1 / (widthOf(l.map((x) => x[1])) || 1);
  if (l.length < 5) return null;
  const from = l.map(([k]) => { const [r, c] = at(k); return [c, r]; }), to = l.map(([, s]) => centre(s.quad).map((v) => v * scale)), miss = (m: Matrix) => from.map((p, i) => dist(apply(m, p[0], p[1]), to[i]));
  let best: { m: Matrix; cost: number } | null = null;
  const n = l.length, flat = (a: number, b: number, c: number) => Math.abs((from[b][0] - from[a][0]) * (from[c][1] - from[a][1]) - (from[b][1] - from[a][1]) * (from[c][0] - from[a][0])) < 0.5;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) {
    if (flat(a, b, c)) continue;
    for (let d = c + 1; d < n; d++) {
      if (flat(a, b, d) || flat(a, c, d) || flat(b, c, d)) continue;
      const four = [a, b, c, d], m = fitPoints(four.map((i) => from[i]), four.map((i) => to[i]));
      if (!m) continue;
      const e = miss(m).sort((x, y) => x - y).slice(0, Math.max(4, Math.floor(n * 0.7))), cost = e.reduce((x, y) => x + y, 0) / e.length;
      if (!best || cost < best.cost) best = { m, cost };
    }
  }
  if (!best) return null;
  const fits = miss(best.m).flatMap((e, i) => (e < 0.12 ? [i] : []));
  if (fits.length < 4) return null;
  const m = (fits.length > 4 && fitPoints(fits.map((i) => from[i]), fits.map((i) => to[i]))) || best.m, off = median(miss(m));
  // Media carta, medida en la rejilla: se busca el tamaño con el que las esquinas caen donde se han visto.
  const back = fitPoints([[-1, -1], [4, -1], [4, 4], [-1, 4], [1.5, 1.5]].map(([x, y]) => apply(m, x, y)), [[-1, -1], [4, -1], [4, 4], [-1, 4], [1.5, 1.5]]);
  if (!back) return null;
  const half = fits.map((i) => l[i][1].quad.map((p) => { const q = apply(back, p[0] * scale, p[1] * scale); return [Math.abs(q[0] - from[i][0]), Math.abs(q[1] - from[i][1])]; }));
  const [hx, hy] = [0, 1].map((k) => median([0, 1, 2, 3].map((j) => median(half.map((h) => h[j][k])))));
  return { off, quad: (r, c) => [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => { const p = apply(m, c + x, r + y); return [p[0] / scale, p[1] / scale]; }) as Quad };
}

/** Una carta localizada, con las esquinas que puede tener: primero las más fiables. */
export interface Place { tries: Quad[]; /** 0: nadie la ha visto, solo se supone que ahí hay una. */ score: number }

/** Busca todas las cartas de la foto. «lanes» es cuántos trozos se pueden mirar a la vez; «onFound» avisa según aparecen. */
export async function findAll(W: number, H: number, look: LookAt, lanes = 1, onFound: (l: Spot[]) => void = () => undefined): Promise<Place[]> {
  let used = 0;
  const see = async (x: number, y: number, w: number, h: number) => { if (used >= LIMIT) return null; used++; return look(x, y, w * ROOM, h * ROOM); };
  /** Añade una carta si no pisa a otra más clara. */
  const put = (l: Spot[], s: Spot | null) => {
    if (!s || s.score <= 0) return;
    const hit = l.filter((x) => dist(centre(s.quad), centre(x.quad)) < sizeOf(s.quad)[0] * 0.6);
    if (hit.some((x) => x.score >= s.score)) return;
    for (const x of hit) l.splice(l.indexOf(x), 1);
    l.push(s);
  };
  const grid = async (rows: number, cols: number) => {
    const l: Spot[] = [], e = Math.min(W / (cols * 63), H / (rows * 88)), w = 63 * e, h = 88 * e, x0 = (W - cols * w) / 2, y0 = (H - rows * h) / 2;
    await together(Array.from({ length: rows * cols }, (_, i) => () => see(x0 + ((i % cols) + 0.5) * w, y0 + (Math.floor(i / cols) + 0.5) * h, w * FILL, h * FILL)), lanes, (s) => {
      const k = s ? sizeOf(s.quad)[0] / (w * FILL) : 0;
      if (k > 0.55 && k < 1.5) { put(l, s); onFound([...l]); }
    });
    return l;
  };
  /** Desde las cartas claras se va a las de al lado, mirando justo donde deberían estar. Devuelve también los sitios donde no se ha visto ninguna. */
  const grow = async (start: Spot[]) => {
    const cells = arrange(start), empty = new Set<Cell>(), gone = new Set<Cell>();
    for (let turn = 0; turn < 6 && used < LIMIT; turn++) {
      const w = widthOf(cells.values()), h = heightOf(cells.values()), gap = (dr: number, dc: number, size: number, usual: number) => { const d = [...cells].flatMap(([k, s]) => { const [r, c] = at(k), n = cells.get(cell(r + dr, c + dc)); return n ? [dist(centre(s.quad), centre(n.quad))] : []; }); return d.length ? median(d) / size : usual; };
      const gu = gap(0, 1, w, 1.05), gv = gap(1, 0, h, 1.04), next = new Map<Cell, number[][]>();
      for (const [k, s] of cells) {
        const [r, c] = at(k), o = centre(s.quad), [u, v] = sides(s.quad);
        for (const [dr, dc, d, g] of [[0, 1, u, gu], [0, -1, u, -gu], [1, 0, v, gv], [-1, 0, v, -gv]] as [number, number, number[], number][]) {
          const to = cell(r + dr, c + dc);
          if (!cells.has(to) && !empty.has(to) && !gone.has(to)) next.set(to, [...(next.get(to) ?? []), [o[0] + d[0] * g, o[1] + d[1] * g]]);
        }
      }
      const jobs = [...next].flatMap(([k, ps]) => {
        const x = ps.reduce((n, p) => n + p[0], 0) / ps.length, y = ps.reduce((n, p) => n + p[1], 0) / ps.length;
        if (x < w * 0.42 || x > W - w * 0.42 || y < h * 0.42 || y > H - h * 0.42) { gone.add(k); return []; }
        return [async () => ({ k, x, y, s: await see(x, y, w, h) })];
      });
      if (!jobs.length) break;
      await together(jobs, lanes, ({ k, x, y, s }) => {
        const size = s ? sizeOf(s.quad)[0] / w : 0;
        if (s && s.score > 1 && dist(centre(s.quad), [x, y]) < w * 0.33 && size > 0.75 && size < 1.33) { cells.set(k, s); onFound([...cells.values()]); } else empty.add(k);
      });
    }
    return { cells, empty };
  };

  const nine = await grid(3, 3), fair = nine.filter((s) => s.score > 1), tidy = fair.length >= 6 ? arrange(fair) : new Map<Cell, Spot>(), whole = tidy.size >= 6 ? lattice(tidy) : null;
  // Bien encuadrada: no hace falta volver a mirar cada una.
  let start = whole && whole.off < 0.06 ? [...tidy.values()] : nine.filter((s) => s.score >= GOOD);
  if (start.length < 2) {
    // Más lejos o descentrada: se vuelve a mirar alrededor de lo que más se parecía a una carta.
    const near = [...nine].sort((a, b) => b.score - a.score).filter((s) => s.score > 0.3 && s.score < GOOD).slice(0, 3), more = [...start];
    await together(near.map((s) => () => see(...centre(s.quad), ...sizeOf(s.quad))), lanes, (s) => { if (s && s.score >= GOOD) put(more, s); });
    start = more;
  }
  if (start.length < 3) {
    const four = (await grid(2, 2)).filter((s) => s.score >= GOOD);
    if (four.length > Math.max(1, start.length)) start = four;
  }
  if (!start.length) start = [...nine].sort((a, b) => b.score - a.score).slice(0, 1);
  let { cells, empty } = await grow(start);
  if (cells.size < 3) {
    // ¿Y si es una sola carta que llena la foto? Tiene que verse mucho mejor que lo encontrado: de lejos, una página entera también parece una carta.
    const [one] = await grid(1, 1), top = Math.max(0, ...[...cells.values()].map((s) => s.score));
    if (one && one.score > top + 1.5) { cells = new Map([[cell(0, 0), one]]); empty = new Set(); }
  }
  if (!cells.size) { onFound([]); return []; }
  const net = lattice(cells), out: { place: Place; r: number; c: number }[] = [];
  for (const [k, s] of cells) { const [r, c] = at(k), q = net?.quad(r, c); out.push({ r, c, place: { score: s.score, tries: !q ? [s.quad] : s.score < GOOD ? [q, s.quad] : [s.quad, q] } }); }
  if (net) for (const k of empty) { const [r, c] = at(k); out.push({ r, c, place: { score: 0, tries: [net.quad(r, c)] } }); }
  // En el orden en que se leen: por filas y de izquierda a derecha.
  return out.sort((a, b) => a.r - b.r || a.c - b.c).map((x) => x.place);
}

/** Lo que hace falta de una versión para saber si se tiene y cuánto cuesta. */
export interface Priced { id: string; oracle_id: string | null; eur: number | null; eur_min: number | null }
/** Una carta de la caja: la versión, si se sabe, o las que puede ser. */
export interface Offer<C extends Priced> { card: C | null; options: C[] }

export type Standing = "missing" | "other" | "have";
/**
 * missing: no hay ninguna copia de esa carta. other: hay, pero de otra edición. have: hay de esa versión.
 * Si no se sabe la versión, basta con tener una de las posibles para no darla por perdida.
 */
export function standing<C extends Priced>({ card, options }: Offer<C>, copies: (id: string) => number, copiesOfCard: (oracle: string) => number): { kind: Standing; copies: number } {
  const versions = card ? [card] : options, n = versions.reduce((t, c) => t + copies(c.id), 0);
  if (n) return { kind: "have", copies: n };
  const any = [...new Set(versions.flatMap((c) => c.oracle_id ?? []))].reduce((t, o) => t + copiesOfCard(o), 0);
  return any ? { kind: "other", copies: any } : { kind: "missing", copies: 0 };
}

/** Precio de una copia normal o, si no existe, de la más barata que haya. Con varias versiones posibles, de la más barata a la más cara. */
export function priceRange<C extends Priced>({ card, options }: Offer<C>): { from: number; to: number } | null {
  const all = (card ? [card] : options).flatMap((c) => c.eur ?? c.eur_min ?? []);
  return all.length ? { from: Math.min(...all), to: Math.max(...all) } : null;
}
/** Suma de una lista. «open»: hay alguna sin versión segura y el total es «desde». «blank»: cuántas no tienen precio. */
export function totalOf<C extends Priced>(l: Offer<C>[]): { sum: number; open: boolean; blank: number } {
  const p = l.map(priceRange);
  return { sum: p.reduce((n, x) => n + (x?.from ?? 0), 0), open: p.some((x) => !!x && x.to > x.from), blank: p.filter((x) => !x).length };
}
