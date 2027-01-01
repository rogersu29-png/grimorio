/** Esquinas de la carta en la foto: arriba izquierda, arriba derecha, abajo derecha y abajo izquierda. */
export type Quad = [number, number][];

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const centre = (q: Quad): [number, number] => [q.reduce((n, p) => n + p[0], 0) / 4, q.reduce((n, p) => n + p[1], 0) / 4];
/** Ancho y alto de la carta en la foto. */
export const sizeOf = (q: Quad): [number, number] => [(dist(q[0], q[1]) + dist(q[3], q[2])) / 2, (dist(q[1], q[2]) + dist(q[0], q[3])) / 2];
export const flip = (q: Quad): Quad => [q[2], q[3], q[0], q[1]];

/** ¿Tiene forma de carta? Descarta esquinas cruzadas y proporciones imposibles. */
export function looksLikeCard(q: Quad): boolean {
  const cross = q.map((a, i) => { const b = q[(i + 1) % 4], c = q[(i + 2) % 4]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); });
  if (!cross.every((v) => v > 0)) return false;
  const [wide, tall] = sizeOf(q), r = tall / wide;
  return wide > 8 && r > 0.75 && r < 2.3;
}

/** ¿Se pisan estas dos cartas? «by» es cuánto se tienen que separar, en tamaños de carta. */
export function overlap(a: Quad, b: Quad, by = 0.88): boolean {
  const [ax, ay] = centre(a), [bx, by_] = centre(b), [w, h] = sizeOf(b), u = [(b[1][0] - b[0][0]) / w, (b[1][1] - b[0][1]) / w], v = [(b[3][0] - b[0][0]) / h, (b[3][1] - b[0][1]) / h];
  return Math.abs((ax - bx) * u[0] + (ay - by_) * u[1]) / w < by && Math.abs((ax - bx) * v[0] + (ay - by_) * v[1]) / h < by;
}
/** Parte común de dos cartas, de 0 a 1. Recorta una con los lados de la otra. */
export function shared(a: Quad, b: Quad): number {
  const area = (p: number[][]) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(s) / 2; };
  let p: number[][] = a;
  for (let i = 0; i < 4 && p.length; i++) {
    const s = b[i], e = b[(i + 1) % 4], side = (z: number[]) => (e[0] - s[0]) * (z[1] - s[1]) - (e[1] - s[1]) * (z[0] - s[0]), out: number[][] = [];
    for (let j = 0; j < p.length; j++) { const c = p[j], d = p[(j + 1) % p.length], x = side(c), y = side(d); if (x >= 0) out.push(c); if ((x >= 0) !== (y >= 0)) { const t = x / (x - y); out.push([c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]); } }
    p = out;
  }
  const both = p.length > 2 ? area(p) : 0;
  return both / (area(a) + area(b) - both || 1);
}

/** Transformación que lleva el cuadrado de lado 1 a las cuatro esquinas. */
function projection(q: Quad): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
/** Puntos de la carta, en tanto por uno, llevados a la foto. */
export function onPhoto(q: Quad, points: number[][]): [number, number][] {
  const [a, b, c, d, e, f, g, i] = projection(q);
  return points.map(([u, v]) => { const k = 1 / (g * u + i * v + 1); return [(a * u + b * v + c) * k, (d * u + e * v + f) * k]; });
}

export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
/** Parte de la carta, en tanto por uno: izquierda, arriba, derecha y abajo. Puede salirse de la carta. */
export type Region = [number, number, number, number];

/**
 * Endereza una parte de la carta y la escribe por colores en «out», ya con la escala que pide cada modelo.
 * Si en la foto es más grande, cada punto es la media de varios, como mucho «most» por lado: así no salen puntos sueltos. Lo que se sale de la foto queda negro.
 */
export function straighten(img: Pixels, q: Quad, [u0, v0, u1, v1]: Region, w: number, h: number, put: (channel: 0 | 1 | 2, index: number, value: number) => void, most = 4) {
  const [a, b, c, d, e, f, g, i] = projection(q), { data, width, height } = img, [cw, ch] = sizeOf(q), n = Math.max(1, Math.min(most, Math.round(Math.max((cw * (u1 - u0)) / w, (ch * (v1 - v0)) / h))));
  if (n === 1) {
    for (let y = 0, j = 0; y < h; y++) {
      const v = v0 + ((v1 - v0) * (y + 0.5)) / h;
      for (let x = 0; x < w; x++, j++) {
        const u = u0 + ((u1 - u0) * (x + 0.5)) / w, k = 1 / (g * u + i * v + 1);
        const sx = (a * u + b * v + c) * k - 0.5, sy = (d * u + e * v + f) * k - 0.5;
        const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
        if (x0 < 0 || y0 < 0 || x0 + 1 >= width || y0 + 1 >= height) { put(0, j, 0); put(1, j, 0); put(2, j, 0); continue; }
        const p = (y0 * width + x0) * 4, r = p + width * 4;
        for (let t = 0; t < 3; t++) put(t as 0 | 1 | 2, j, (data[p + t] * (1 - fx) + data[p + 4 + t] * fx) * (1 - fy) + (data[r + t] * (1 - fx) + data[r + 4 + t] * fx) * fy);
      }
    }
    return;
  }
  const red = new Float32Array(w), green = new Float32Array(w), blue = new Float32Array(w), W = w * n, step = (u1 - u0) / W, all = 1 / (n * n);
  for (let y = 0; y < h; y++) {
    red.fill(0); green.fill(0); blue.fill(0);
    for (let s = 0; s < n; s++) {
      // A lo largo de una fila todo crece a pasos iguales.
      const v = v0 + ((v1 - v0) * (y * n + s + 0.5)) / (h * n), u = u0 + step / 2, dx = a * step, dy = d * step, dz = g * step;
      let px = a * u + b * v + c, py = d * u + e * v + f, pz = g * u + i * v + 1;
      for (let x = 0; x < W; x++, px += dx, py += dy, pz += dz) {
        const sx = px / pz, sy = py / pz;
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        const p = ((sy | 0) * width + (sx | 0)) * 4, o = (x / n) | 0;
        red[o] += data[p]; green[o] += data[p + 1]; blue[o] += data[p + 2];
      }
    }
    for (let x = 0, j = y * w; x < w; x++, j++) { put(0, j, red[x] * all); put(1, j, green[x] * all); put(2, j, blue[x] * all); }
  }
}
/** Un trozo rectangular de la foto: izquierda, arriba, ancho y alto. */
export const box = (x: number, y: number, w: number, h: number): Quad => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/** Rectángulo de la foto que contiene esa parte de la carta, con un poco de margen: izquierda, arriba, ancho y alto. */
export function around(q: Quad, [u0, v0, u1, v1]: Region, width: number, height: number): [number, number, number, number] {
  const at = onPhoto(q, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  const xs = at.map((p) => p[0]), ys = at.map((p) => p[1]), x = Math.max(0, Math.floor(Math.min(...xs)) - 3), y = Math.max(0, Math.floor(Math.min(...ys)) - 3);
  return [x, y, Math.min(width, Math.ceil(Math.max(...xs)) + 3) - x, Math.min(height, Math.ceil(Math.max(...ys)) + 3) - y];
}

/** Una carta encontrada en la foto. */
export interface Spot { quad: Quad; /** De 0 a 1. */ score: number }
/** De varias que se pisan, la más clara. */
export function best(l: Spot[], same = 0.45): Spot[] {
  const out: Spot[] = [];
  for (const s of [...l].sort((a, b) => b.score - a.score)) if (looksLikeCard(s.quad) && out.every((o) => shared(o.quad, s.quad) < same)) out.push(s);
  return out;
}
/** La carta que se está enseñando a la cámara: grande y centrada. Las de alrededor, aunque se vean bien, no cuentan. */
export function main(l: Spot[], w: number, h: number): Spot | null {
  const value = (s: Spot) => { const [x, y] = centre(s.quad), a = sizeOf(s.quad)[0] / Math.min(w, h); return a < 0.14 ? 0 : Math.sqrt(a) * (1 - 0.9 * Math.min(1, Math.hypot((x - w / 2) / w, (y - h / 2) / h) * 1.6)) * (0.4 + s.score); };
  const top = [...l].sort((a, b) => value(b) - value(a))[0];
  return top && value(top) > 0 ? top : null;
}
/** Por filas y de izquierda a derecha, como se leen. */
export function inRows(l: Spot[]): Spot[] {
  const rest = [...l].sort((a, b) => centre(a.quad)[1] - centre(b.quad)[1]), out: Spot[] = [];
  while (rest.length) {
    const first = rest[0], y = centre(first.quad)[1], h = Math.min(...sizeOf(first.quad)), row = rest.filter((s) => centre(s.quad)[1] - y < h * 0.55);
    out.push(...row.sort((a, b) => centre(a.quad)[0] - centre(b.quad)[0]));
    for (const s of row) rest.splice(rest.indexOf(s), 1);
  }
  return out;
}
/** En una página o en una fila todas están puestas igual: el sitio de una carta con el tamaño y la postura de las reconocidas más cercanas. */
export function likeNear(q: Quad, known: Quad[]): Quad {
  const c = centre(q), turn = (k: Quad) => Math.atan2(k[1][1] - k[0][1], k[1][0] - k[0][0]), near = [...known].sort((a, b) => Math.hypot(centre(a)[0] - c[0], centre(a)[1] - c[1]) - Math.hypot(centre(b)[0] - c[0], centre(b)[1] - c[1])).slice(0, 3);
  const same = near.filter((k) => Math.cos(turn(k) - turn(near[0])) > 0.9);
  return [0, 1, 2, 3].map((i) => [0, 1].map((d) => c[d] + same.reduce((n, k) => n + k[i][d] - centre(k)[d], 0) / same.length)) as Quad;
}
