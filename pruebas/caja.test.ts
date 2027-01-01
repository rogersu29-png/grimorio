// node --experimental-strip-types pruebas/caja.test.ts
// Varias cartas en una foto: cuáles cuentan, en qué orden, cuáles tiene y qué falta por comprar. Sin cámara ni modelos.
import assert from "node:assert/strict";
import { owned, priceRange, stand, standing, totalOf, type Priced } from "../src/lib/scan/box.ts";
import { best, centre, flip, inRows, likeNear, looksLikeCard, main, onPhoto, overlap, shared, sizeOf, straighten, type Quad, type Spot } from "../src/lib/scan/geometry.ts";

let n = 0;
const ok = (what: string, a: unknown, b: unknown = true) => { n++; assert.deepEqual(a, b, what); };
const near = (a: number, b: number, by: number) => Math.abs(a - b) < by;
/** Una carta de ese ancho con el centro ahí, girada unos grados. */
const card = (x: number, y: number, w: number, turn = 0): Quad => { const h = (w * 88) / 63, a = (turn * Math.PI) / 180; return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([p, q]) => [x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a)]) as Quad; };
const spot = (quad: Quad, score = 0.9): Spot => ({ quad, score });
/** Página de cartas girada: el centro de cada una, por filas. */
const page = (rows: number, cols: number, w: number, turn = 0) => { const a = (turn * Math.PI) / 180, h = (w * 88) / 63; return Array.from({ length: rows * cols }, (_, i) => { const p = ((i % cols) - (cols - 1) / 2) * w * 1.05, q = (Math.floor(i / cols) - (rows - 1) / 2) * h * 1.05; return card(700 + p * Math.cos(a) - q * Math.sin(a), 900 + p * Math.sin(a) + q * Math.cos(a), w, turn); }); };

ok("tamaño y centro", [sizeOf(card(300, 400, 126, 30)).map(Math.round), centre(card(300, 400, 126, 30)).map(Math.round)], [[126, 176], [300, 400]]);
ok("del revés y otra vez del revés, la misma", flip(flip(card(1, 2, 90))), card(1, 2, 90));
ok("tumbada o inclinada también es una carta", [card(200, 200, 90, 90), card(200, 200, 90, 200), [[100, 100], [190, 110], [200, 215], [95, 200]] as Quad].every(looksLikeCard));
ok("con las esquinas cruzadas, o muy larga, no", [[[0, 0], [90, 0], [0, 126], [90, 126]], [[0, 0], [90, 0], [90, 320], [0, 320]]].some((q) => looksLikeCard(q as Quad)), false);

ok("la misma carta, todo en común", near(shared(card(500, 500, 100), card(500, 500, 100)), 1, 1e-6));
ok("medio ancho corrida, un tercio en común", near(shared(card(500, 500, 100), card(550, 500, 100)), 1 / 3, 1e-6));
ok("separadas, nada", shared(card(500, 500, 100), card(700, 500, 100)), 0);
ok("girada no cambia nada", near(shared(card(500, 500, 100, 40), card(500 + 50 * Math.cos(0.698), 500 + 50 * Math.sin(0.698), 100, 40)), 1 / 3, 0.01));
ok("dos vecinas no se pisan", overlap(card(0, 0, 100), card(105, 0, 100)), false);
ok("la que se ha movido un poco entre fotogramas es la misma", overlap(card(0, 0, 100), card(25, 20, 100), 0.4));
ok("una vecina no se toma por la que se ha movido", overlap(card(0, 0, 100), card(60, 0, 100), 0.4), false);

ok("de dos avisos de la misma carta queda el más claro", best([spot(card(500, 500, 100), 0.5), spot(card(505, 498, 102), 0.9), spot(card(700, 500, 100), 0.4)]).map((s) => s.score), [0.9, 0.4]);
ok("dos que se tapan a medias son dos", best([spot(card(500, 500, 100)), spot(card(560, 500, 100))]).length, 2);

const rows = (l: Quad[]) => { const mixed = [...l].map((quad, i) => ({ i, s: spot(quad) })).sort((a, b) => Math.sin(a.i * 7) - Math.sin(b.i * 7)); return inRows(mixed.map((m) => m.s)).map((s) => l.indexOf(s.quad)); };
ok("por filas, como se lee", rows(page(3, 3, 300)), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
ok("girada un poco", rows(page(3, 4, 250, 5)), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
ok("tumbadas", rows([card(200, 200, 100, 90), card(360, 205, 100, 90), card(200, 320, 100, 90), card(360, 318, 100, 90)]), [0, 1, 2, 3]);

{
  // Una página girada: a la que salió en forma de rombo se le pone el tamaño y la postura de las de al lado. La vecina tumbada no cuenta.
  const l = page(3, 3, 300, 4), bad = card(centre(l[4])[0], centre(l[4])[1], 200, 49), fixed = likeNear(bad, [l[0], l[1], l[3], card(...centre(l[5]), 300, 94)]);
  ok("la que tiene mal las esquinas copia a sus vecinas", fixed.every((p, i) => near(p[0], l[4][i][0], 2) && near(p[1], l[4][i][1], 2)));
}
ok("la que se enseña es la del centro", centre(main([spot(card(150, 200, 260)), spot(card(540, 960, 420)), spot(card(950, 1700, 260))], 1080, 1920)!.quad).map(Math.round), [540, 960]);
ok("las pequeñas de alrededor no cuentan", main([spot(card(540, 960, 90))], 1080, 1920), null);

{
  // Enderezar: cada punto de la carta sale de su sitio en la foto.
  const q = card(150, 150, 120, 25), data = new Uint8ClampedArray(300 * 300 * 4);
  for (let y = 0; y < 300; y++) for (let x = 0; x < 300; x++) { data[(y * 300 + x) * 4] = x / 2; data[(y * 300 + x) * 4 + 1] = y / 2; }
  const right = (w: number, h: number, most?: number) => {
    const out = [new Float32Array(w * h), new Float32Array(w * h)], where = onPhoto(q, Array.from({ length: w * h }, (_, i) => [((i % w) + 0.5) / w, (Math.floor(i / w) + 0.5) / h]));
    straighten({ data, width: 300, height: 300 }, q, [0, 0, 1, 1], w, h, (c, i, v) => { if (c < 2) out[c][i] = v * 2; }, most);
    return where.every(([x, y], i) => near(out[0][i], x - 0.5, 1.6) && near(out[1][i], y - 0.5, 1.6));
  };
  ok("enderezar lee cada punto de donde está, también al reducir", [right(120, 168), right(200, 280), right(40, 56), right(4, 5), right(4, 5, 8)], [true, true, true, true, true]);
  let dark = 0;
  straighten({ data: data.fill(200), width: 300, height: 300 }, card(0, 150, 120), [0, 0, 1, 1], 10, 14, (c, i, v) => { if (!c && v === 0) dark++; });
  ok("lo que se sale de la foto queda negro", dark, 70);
}

const c = (id: string, oracle_id: string, eur: number | null, eur_min = eur): Priced => ({ id, oracle_id, eur, eur_min }), a1 = c("a1", "aaaaaaaa-1", 2), a2 = c("a2", "aaaaaaaa-1", 0.5), b1 = c("b1", "b", null, 7), sin = c("s", "s", null);
const have = (mine: Record<string, number>, all: Record<string, number>) => ({ copies: (id: string) => mine[id] ?? 0, cards: (o: string) => all[o] ?? 0 });
ok("no está", standing({ card: a1, options: [] }, have({}, {})), { kind: "missing", copies: 0 });
ok("está en otra edición", standing({ card: a1, options: [] }, have({ a2: 3 }, { aaaaaaaa: 3 })), { kind: "other", copies: 3 });
ok("está esa misma", standing({ card: a1, options: [a1, a2] }, have({ a1: 1, a2: 3 }, { aaaaaaaa: 4 })), { kind: "have", copies: 1 });
ok("sin saber la edición, vale tener una de ellas", standing({ card: null, options: [a1, a2] }, have({ a2: 1 }, { aaaaaaaa: 1 })), { kind: "have", copies: 1 });
ok("sin conexión, solo con lo que sabe el escáner", stand(["x", "y"], ["aaaaaaaa"], have({}, { aaaaaaaa: 2 })), { kind: "other", copies: 2 });
ok("sin saber qué carta es en las reglas, le falta", stand(["x"], [], have({}, { aaaaaaaa: 2 })).kind, "missing");
ok("cuenta cualquier edición, salvo que pida la misma", [owned("have", false), owned("other", false), owned("missing", false), owned("have", true), owned("other", true)], [true, true, false, true, false]);
ok("precio de una versión", priceRange({ card: a1, options: [a1, a2] }), { from: 2, to: 2 });
ok("precio sin saber la edición", priceRange({ card: null, options: [a1, a2] }), { from: 0.5, to: 2 });
ok("solo existe en foil", priceRange({ card: b1, options: [] }), { from: 7, to: 7 });
ok("sin precio", priceRange({ card: sin, options: [] }), null);
ok("total: suma, si es «desde» y cuántas sin precio", totalOf([{ card: a1, options: [] }, { card: null, options: [a1, a2] }, { card: sin, options: [] }]), { sum: 2.5, open: true, blank: 1 });
console.log(`Caja: ${n} comprobaciones correctas.`);
