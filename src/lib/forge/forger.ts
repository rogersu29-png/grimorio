// Crea los mazos en un hilo aparte, para que la pantalla no se pare. Las cuentas son del motor (engine/); aquí se traducen a lo que usa la app.
import { abrir, arranque, buscarEjes, comandantes, crear, entender, letras, type Eje, type Mesa, type Puesta } from "./engine/forja.js";
import { aUnaCarta, buscarCombos, type Combo, type Recetas } from "./engine/combos.js";
import { optimizar, type Foto } from "./engine/optimizar.js";
import type { Api, Ask, ComboView, Improved, Made, Owned, Piece, Placed, Reply, Shape, Theme, Wish } from "./types";

type Precon = [name: string, day: string, lead: number, cards: [number, number][]];
let m: Mesa, precons: Precon[] = [], recipes: Recetas, byName = new Map<string, number>();

const unpack = async <T,>(b: ArrayBuffer): Promise<T> => JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) as T;
const piece = (i: number): Piece => { const c = m.cartas[i]; return { i, n: c.nombre, es: c.es, cost: c.coste, mv: c.mv, colors: letras(c.ident), price: c.basica ? 0 : c.precio, basic: c.basica, land: c.tierra }; };
const themes = (l: Eje[]): Theme[] => l.map((e) => ({ key: e.clave, name: e.nombre.replace(/^Tribu: /, "") }));
const placed = (l: Puesta[]): Placed[] => l.map((x) => ({ ...piece(x.carta), copies: x.copias, mine: x.mia, use: x.uso, why: x.motivos, worth: x.valor }));
const combo = (c: Combo): ComboView => ({ text: c.texto, wins: c.gana, cards: c.cartas.map(piece), also: (c.otras ?? []).map((l) => l.slice(0, 4).map(piece)), how: c.como, needs: c.pide ?? null, finish: (c.remata ?? []).slice(0, 3).map(piece), two: c.dos, missing: (c.falta ?? []).map((f) => ({ ...piece(f.carta), mine: f.mia })) });
const shape = (f: Foto): Shape => ({ lands: f.tierras, uses: f.usos, curve: f.curva, average: f.medio, start: f.arranque });

/** Las cartas de dos caras se guardan a veces solo con el nombre de la primera. */
const find = (name: string) => byName.get(name) ?? byName.get(name.split(" // ")[0]);
const owned = (l: Owned) => { const out = new Map<number, number>(); for (const [name, n] of l) { const i = find(name); if (i !== undefined) out.set(i, (out.get(i) ?? 0) + n); } return out; };
const asked = (w: Wish, l: Owned) => ({ estilo: w.style, temas: w.themes, presupuesto: w.budget, precioMax: w.cardMax, evitar: w.avoid, soloMias: w.onlyMine, no: w.no, semilla: w.seed, coleccion: owned(l) });

/** Pone el precio del día. Si se aparta demasiado hacia abajo del que se comprobó al analizar la carta, casi siempre es de una edición que no se puede jugar: se deja el comprobado. */
function reprice(keys: ArrayBuffer, prices: ArrayBuffer) {
  const at = (v: DataView, k: number) => v.getUint16(k) * 2 ** 32 + v.getUint32(k + 2), k = new DataView(keys), p = new DataView(prices), today = new Map<number, number>();
  for (let i = 0; i + 10 <= p.byteLength; i += 10) today.set(at(p, i), p.getInt32(i + 6));
  m.cartas.forEach((c, i) => { const now = today.get(at(k, i * 6)); if (now !== undefined && now >= 0 && !(c.precio >= 50 && now < c.precio * 0.4)) c.precio = now; });
}

function make({ lead, wish, owned: l }: Api["make"]["with"]): Made {
  const p = asked(wish, l), wanted = new Set([...wish.keep, ...wish.add, lead]), no = new Set(wish.no), fame = (i: number) => m.cartas[i].fama;
  let z = crear(m, { ...p, comandante: lead, si: [...wish.keep, ...wish.add], no: [...no] }), found = buscarCombos(recipes, new Set(z.cartas.map((x) => x.carta)), fame);
  // Un mazo nuevo no lleva combos de dos cartas si no se han pedido justo esas cartas.
  for (let k = 0; k < 8; k++) {
    const drop = found.filter((c) => c.dos || wish.noCombos).map((c) => c.cartas.filter((i) => !wanted.has(i)).sort((a, b) => fame(a) - fame(b))[0]).filter((i) => i !== undefined);
    if (!drop.length) break;
    for (const i of drop) no.add(i);
    z = crear(m, { ...p, comandante: lead, si: [...wish.keep, ...wish.add], no: [...no] });
    found = buscarCombos(recipes, new Set(z.cartas.map((x) => x.carta)), fame);
  }
  const have = new Set(z.cartas.map((x) => x.carta)), ident = m.cartas[lead].ident, mine = (i: number) => p.coleccion.has(i);
  const fits = (i: number) => { const c = m.cartas[i]; return (c.ident & ~ident) === 0 && !wish.no.includes(i) && (mine(i) || (!wish.onlyMine && c.precio >= 0 && (wish.cardMax === null || c.precio <= wish.cardMax) && (wish.budget === null || c.precio <= wish.budget))); };
  // Sin el comandante no se juega: es lo primero. Después, el orden del motor.
  let sum = 0;
  const shopping = [...z.compra].sort((a, b) => Number(b.carta === lead) - Number(a.carta === lead)).map((x) => ({ ...piece(x.carta), sum: (sum += Math.max(0, x.precio)), meanwhile: x.mientras === null || x.carta === lead ? null : piece(x.mientras) }));
  return {
    kind: "made", chiefs: [piece(lead)], themes: themes(z.ejes), goals: z.metas, cards: placed(z.cartas), warnings: z.avisos, missing: z.falta, total: z.total,
    more: themes(buscarEjes(m, lead, [], 9)).filter((t) => !z.ejes.some((e) => e.clave === t.key)).slice(0, 5),
    shape: { lands: z.tierras, uses: z.usos, curve: z.curva, average: z.medio, start: arranque(m, z, 1200) },
    shopping,
    combos: found.map(combo), near: wish.noCombos ? [] : aUnaCarta(m, recipes, have, fits, (i) => (mine(i) ? 0 : Math.max(0, m.cartas[i].precio)), mine).map(combo)
  };
}

function improve({ from, wish, owned: l, changes }: Api["improve"]["with"]): Improved | { kind: "no-lead" } {
  let chiefs: number[], cards: Map<number, number>, unknown = 0;
  if ("precon" in from) { const [, , lead, list] = precons[from.precon]; chiefs = [lead]; cards = new Map(list); } else {
    chiefs = from.chiefs.flatMap((n) => find(n) ?? []);
    cards = owned(from.cards);
    unknown = from.cards.reduce((s, [name, n]) => s + (find(name) === undefined ? n : 0), 0) + from.chiefs.length - chiefs.length;
  }
  if (!chiefs.length) return { kind: "no-lead" };
  const r = optimizar(m, { ...asked(wish, l), jefes: chiefs, cartas: cards, aparte: unknown, cambios: changes, proteger: wish.keep, meter: wish.add, combos: recipes, sinCombos: wish.noCombos });
  return {
    kind: "improved", chiefs: r.jefes.map(piece), themes: themes(r.ejes), goals: r.metas, cards: placed(r.final), faults: r.fallos, spent: r.gasto, weak: r.flojas.map(piece), done: r.listo,
    warnings: [...(unknown ? [unknown === 1 ? "No conozco una de las cartas del mazo. La dejo como está." : `No conozco ${unknown} cartas del mazo. Las dejo como están.`] : []), ...r.avisos],
    swaps: r.cambios.map((c) => ({ out: c.sale === null ? null : piece(c.sale), in: c.entra === null ? null : piece(c.entra), whyOut: c.porqueSale, whyIn: c.porqueEntra, price: c.precio, mine: c.mia, fix: c.clase === "arreglo" })),
    before: shape(r.antes), shape: shape(r.despues), combos: r.combos.map(combo), near: r.casi.map(combo)
  };
}

const DO: { [K in keyof Api]: (x: Api[K]["with"]) => Api[K]["gives"] | Promise<Api[K]["gives"]> } = {
  async open({ cards, support, keys, prices }) {
    const [c, s] = await Promise.all([unpack<unknown[]>(cards), unpack<{ vocabulary: { temas: string[]; nombresTemas: Record<string, [string, string]> }; precons: Precon[]; combos: Recetas }>(support)]);
    m = abrir({ ...s.vocabulary, cartas: c }); precons = s.precons; recipes = s.combos;
    byName = new Map();
    for (const x of m.cartas) byName.set(x.nombre, x.i);
    for (const x of m.cartas) { const front = x.nombre.split(" // ")[0]; if (!byName.has(front)) byName.set(front, x.i); }
    if (prices) reprice(keys, prices);
    const used = new Map<number, number>();
    for (const x of m.cartas) for (const t of x.da.keys()) used.set(t, (used.get(t) ?? 0) + 1);
    return {
      themes: s.vocabulary.temas.map((key, t) => ({ key, name: s.vocabulary.nombresTemas[key][0].replace(/^Tribu: /, ""), n: used.get(t) ?? 0 })).filter((x) => x.n >= 12).map(({ key, name }) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name, "es")),
      leads: m.cartas.filter((x) => x.lider).map((x) => ({ i: x.i, n: x.nombre, es: x.es, colors: letras(x.ident) })),
      precons: precons.map(([name, day, lead], id) => ({ id, name, year: day.slice(0, 4), lead: m.cartas[lead].es })), fresh: !!prices
    };
  },
  make, improve,
  leads({ colors, wish, owned: l }) {
    const p = asked(wish, l), limit = wish.cardMax ?? wish.budget;
    return comandantes(m, { ...p, colores: colors === null ? null : [...colors].reduce((n, c) => n | (1 << "WUBRG".indexOf(c)), 0), precioMax: limit }, 9).map((x) => ({ ...piece(x.carta), why: x.motivos, themes: themes(x.ejes), mine: p.coleccion.has(x.carta) }));
  },
  understand(text) {
    const e = entender(m, text);
    return { phrases: e.frases, doubts: e.dudas, themes: e.temas, avoid: e.evitar, keep: e.si, no: e.no, style: e.estilo ?? null, colors: e.colores === undefined ? null : letras(e.colores), budget: e.presupuesto ?? null, cardMax: e.precioMax ?? null, noCombos: !!e.sinCombos };
  },
  texts: (b) => unpack<string[]>(b)
};

const port = self as unknown as { postMessage: (r: Reply) => void; onmessage: (e: MessageEvent<Ask>) => void };
port.onmessage = async ({ data }) => {
  try { port.postMessage({ id: data.id, ok: await (DO[data.do] as (x: unknown) => unknown)(data.with) }); } catch (e) { port.postMessage({ id: data.id, bad: e instanceof Error ? e.message : String(e) }); }
};
