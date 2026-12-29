/** Esquinas de la carta en la foto: arriba izquierda, arriba derecha, abajo derecha y abajo izquierda. */
export type Quad = [number, number][];

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Ordena cuatro puntos sueltos empezando por el lado corto de arriba. Queda la duda de si la carta está del revés. */
export function orderCorners(p: Quad): Quad {
  const cx = p.reduce((n, v) => n + v[0], 0) / 4, cy = p.reduce((n, v) => n + v[1], 0) / 4;
  let q = [...p].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  if (dist(q[1], q[0]) + dist(q[3], q[2]) > dist(q[2], q[1]) + dist(q[0], q[3])) q = [q[1], q[2], q[3], q[0]];
  return q[0][1] + q[1][1] <= q[2][1] + q[3][1] ? q : flip(q);
}
export const flip = (q: Quad): Quad => [q[2], q[3], q[0], q[1]];

/** ¿Tiene forma de carta? Descarta esquinas cruzadas, manchas pequeñas y proporciones imposibles. */
export function looksLikeCard(q: Quad, w: number, h: number): boolean {
  const cross = q.map((a, i) => { const b = q[(i + 1) % 4], c = q[(i + 2) % 4]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); });
  if (!cross.every((v) => v > 0)) return false;
  const wide = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, tall = (dist(q[1], q[2]) + dist(q[0], q[3])) / 2, r = tall / wide;
  return wide * tall > w * h * 0.03 && r > 1 && r < 2.1;
}

/** Transformación que lleva el cuadrado de lado 1 a las cuatro esquinas. */
function projection(q: Quad): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}

export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
/** Parte de la carta, en tanto por uno: izquierda, arriba, derecha y abajo. */
export type Region = [number, number, number, number];

/** Endereza una parte de la carta y la escribe por colores en «out», ya con la escala que pide cada modelo. */
export function straighten(img: Pixels, q: Quad, [u0, v0, u1, v1]: Region, w: number, h: number, put: (channel: 0 | 1 | 2, index: number, value: number) => void) {
  const [a, b, c, d, e, f, g, i] = projection(q), { data, width, height } = img;
  for (let y = 0, n = 0; y < h; y++) {
    const v = v0 + ((v1 - v0) * y) / h;
    for (let x = 0; x < w; x++, n++) {
      const u = u0 + ((u1 - u0) * x) / w, k = 1 / (g * u + i * v + 1);
      const sx = (a * u + b * v + c) * k, sy = (d * u + e * v + f) * k;
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      if (x0 < 0 || y0 < 0 || x0 + 1 >= width || y0 + 1 >= height) { put(0, n, 0); put(1, n, 0); put(2, n, 0); continue; }
      const p = (y0 * width + x0) * 4, r = p + width * 4;
      for (let ch = 0; ch < 3; ch++) put(ch as 0 | 1 | 2, n, (data[p + ch] * (1 - fx) + data[p + 4 + ch] * fx) * (1 - fy) + (data[r + ch] * (1 - fx) + data[r + 4 + ch] * fx) * fy);
    }
  }
}

/** Rectángulo de la foto que contiene esa parte de la carta, con un poco de margen: izquierda, arriba, ancho y alto. */
export function around(q: Quad, [u0, v0, u1, v1]: Region, width: number, height: number): [number, number, number, number] {
  const [a, b, c, d, e, f, g, i] = projection(q), at = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => { const k = 1 / (g * u + i * v + 1); return [(a * u + b * v + c) * k, (d * u + e * v + f) * k]; });
  const xs = at.map((p) => p[0]), ys = at.map((p) => p[1]), x = Math.max(0, Math.floor(Math.min(...xs)) - 3), y = Math.max(0, Math.floor(Math.min(...ys)) - 3);
  return [x, y, Math.min(width, Math.ceil(Math.max(...xs)) + 3) - x, Math.min(height, Math.ceil(Math.max(...ys)) + 3) - y];
}
