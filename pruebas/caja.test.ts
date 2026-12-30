// node --experimental-strip-types pruebas/caja.test.ts
// Varias cartas en una foto: dónde está cada una y qué falta por comprar. En vez del modelo, un buscador de mentira que ve la carta más cercana.
import assert from "node:assert/strict";
import { arrange, centre, findAll, lattice, overlap, priceRange, sizeOf, standing, totalOf, type LookAt, type Priced, type Spot } from "../src/lib/scan/box.ts";
import type { Quad } from "../src/lib/scan/geometry.ts";

let n = 0;
const ok = (what: string, a: unknown, b: unknown = true) => { n++; assert.deepEqual(a, b, what); };
const W = 1440, H = 1920;
/** Una carta de ese ancho con el centro ahí, girada unos grados. */
const card = (x: number, y: number, w: number, turn = 0): Quad => { const h = (w * 88) / 63, a = (turn * Math.PI) / 180; return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([p, q]) => [x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a)]) as Quad; };
const page = (rows: number, cols: number, w: number, o: { x?: number; y?: number; gap?: number; turn?: number; skip?: number[] } = {}) => {
  const { x = W / 2, y = H / 2, gap = 1.05, turn = 0, skip = [] } = o, h = (w * 88) / 63, a = (turn * Math.PI) / 180;
  return Array.from({ length: rows * cols }, (_, i) => i).filter((i) => !skip.includes(i)).map((i) => { const p = ((i % cols) - (cols - 1) / 2) * w * gap, q = (Math.floor(i / cols) - (rows - 1) / 2) * h * gap; return card(x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a), w, turn); });
};
/** Ve la carta que tenga más cerca del centro del trozo, mejor cuanto más centrada y más entera. «blind»: cartas que nunca se ven bien. */
const eyes = (cards: Quad[], o: { blind?: number[]; count?: { n: number } } = {}): LookAt => async (x, y, w, h) => {
  if (o.count) o.count.n++;
  const near = cards.map((q, i) => ({ q, i, d: Math.hypot(centre(q)[0] - x, centre(q)[1] - y) / sizeOf(q)[0], k: w / sizeOf(q)[0] })).filter(({ q }) => q.every(([a, b]) => Math.abs(a - x) < w * 0.62 && Math.abs(b - y) < h * 0.62)).sort((a, b) => a.d - b.d)[0];
  if (!near) return null;
  const score = o.blind?.includes(near.i) ? 0.2 : 4.5 - near.d * 6 - Math.max(0, near.k - 2.2) * 3;
  return { quad: near.q.map(([a, b]) => [a + (x - centre(near.q)[0]) * 0.1, b]) as Quad, score };
};
/** Cartas halladas: cuántas, y si cada una está en su sitio y sin repetir. */
const found = async (cards: Quad[], look = eyes(cards)) => { const l = await findAll(W, H, look, 3), hit = l.map((p) => cards.findIndex((q) => Math.hypot(centre(q)[0] - centre(p.tries[0])[0], centre(q)[1] - centre(p.tries[0])[1]) < sizeOf(q)[0] * 0.15)); return { all: new Set(hit).size === cards.length && !hit.includes(-1), n: l.length, order: hit }; };

ok("página de nueve", await found(page(3, 3, 420)), { all: true, n: 9, order: [0, 1, 2, 3, 4, 5, 6, 7, 8] });
ok("girada un poco", (await found(page(3, 3, 400, { turn: 4 }))).all);
ok("más lejos", (await found(page(3, 3, 340))).all);
ok("descentrada", (await found(page(3, 3, 380, { x: 640, y: 1040 }))).all);
ok("faltan dos cartas en la página", (await found(page(3, 3, 420, { skip: [2, 6] }))).order.filter((i) => i >= 0).length, 7);
ok("cuatro grandes", (await found(page(2, 2, 600))).all);
ok("una sola", await found([card(W / 2, H / 2, 900)]), { all: true, n: 1, order: [0] });
ok("mesa vacía", await findAll(W, H, async () => null), []);
{
  const cards = page(3, 3, 420), l = await findAll(W, H, eyes(cards, { blind: [5] }));
  const lost = l.find((p) => p.score === 0);
  ok("la que no se ve se deduce de las demás", !!lost && Math.hypot(...[0, 1].map((i) => centre(lost.tries[0])[i] - centre(cards[5])[i])) < 25);
}
{
  const count = { n: 0 };
  await findAll(W, H, eyes(page(3, 3, 420), { count }));
  ok("bien encuadrada, casi una mirada por carta", count.n <= 12);
  count.n = 0;
  await findAll(W, H, async (x, y, w, h) => { count.n++; return { quad: card(x + 90, y + 70, w * 0.5), score: 1.4 }; });
  ok("nunca mira sin fin", count.n <= 48);
}
const spots = page(3, 3, 400, { turn: 3 }).map((quad, i): Spot => ({ quad, score: 3 - i / 10 })), net = lattice(arrange(spots))!;
ok("la rejilla coloca bien las esquinas", Math.max(...net.quad(1, 1).flatMap((p, i) => [Math.abs(p[0] - spots[4].quad[i][0]), Math.abs(p[1] - spots[4].quad[i][1])])) < 3);
ok("con pocas cartas no hay rejilla", lattice(arrange(spots.slice(0, 3))), null);
ok("dos vecinas no se pisan", overlap(spots[0].quad, spots[1].quad), false);
ok("una encima de otra, sí", overlap(card(500, 500, 400), card(560, 540, 400)));

const c = (id: string, oracle_id: string, eur: number | null, eur_min = eur): Priced => ({ id, oracle_id, eur, eur_min }), a1 = c("a1", "a", 2), a2 = c("a2", "a", 0.5), b1 = c("b1", "b", null, 7), sin = c("s", "s", null);
const have = (mine: Record<string, number>, all: Record<string, number>) => [(id: string) => mine[id] ?? 0, (o: string) => all[o] ?? 0] as const;
ok("no está", standing({ card: a1, options: [] }, ...have({}, {})), { kind: "missing", copies: 0 });
ok("está en otra edición", standing({ card: a1, options: [] }, ...have({ a2: 3 }, { a: 3 })), { kind: "other", copies: 3 });
ok("está esa misma", standing({ card: a1, options: [a1, a2] }, ...have({ a1: 1, a2: 3 }, { a: 4 })), { kind: "have", copies: 1 });
ok("sin saber la edición, vale tener una de ellas", standing({ card: null, options: [a1, a2] }, ...have({ a2: 1 }, { a: 1 })), { kind: "have", copies: 1 });
ok("precio de una versión", priceRange({ card: a1, options: [a1, a2] }), { from: 2, to: 2 });
ok("precio sin saber la edición", priceRange({ card: null, options: [a1, a2] }), { from: 0.5, to: 2 });
ok("solo existe en foil", priceRange({ card: b1, options: [] }), { from: 7, to: 7 });
ok("sin precio", priceRange({ card: sin, options: [] }), null);
ok("total: suma, si es «desde» y cuántas sin precio", totalOf([{ card: a1, options: [] }, { card: null, options: [a1, a2] }, { card: sin, options: [] }]), { sum: 2.5, open: true, blank: 1 });
console.log(`Caja: ${n} comprobaciones correctas.`);
