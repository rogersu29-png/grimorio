// Reglas y cuentas del Simulador. Trabaja con una copia de la lista: nada de aquí guarda datos ni toca el mazo.

/** Probabilidad de sacar justo k de las «hits» que hay en un mazo de «size» cartas, robando n sin devolver ninguna. */
export function exactly(size: number, hits: number, n: number, k: number): number {
  if (k < 0 || k > hits || n - k > size - hits || k > n) return 0;
  // Se va multiplicando carta a carta: con 100 cartas las combinaciones enteras no caben en un número normal.
  let p = 1;
  for (let i = 0; i < k; i++) p *= ((hits - i) * (n - i)) / ((k - i) * (size - i));
  for (let i = 0; i < n - k; i++) p *= (size - hits - i) / (size - k - i);
  return p;
}
export function between(size: number, hits: number, n: number, a: number, b: number): number {
  let t = 0;
  for (let k = a; k <= b; k++) t += exactly(size, hits, n, k);
  return Math.min(1, t);
}
export const atLeast = (size: number, hits: number, n: number, k: number) => (k <= 0 ? 1 : between(size, hits, n, k, Math.min(n, hits)));

export type Players = 2 | 4;
export interface Setup { players: Players; /** true: sale el usuario. */ first: boolean }
export const HAND = 7;
/** Con dos jugadores, quien sale no roba en su primer turno. Con más, roban todos. */
export const drawsFirstTurn = (s: Setup) => !(s.first && s.players === 2);
/** Cartas vistas al llegar a un turno, contando su robo. */
export const seenBy = (turn: number, s: Setup, size: number) => Math.min(size, HAND + turn - (drawsFirstTurn(s) ? 0 : 1));
/** Cartas que van al fondo tras cambiar de mano. Con más de dos jugadores, el primer cambio es gratis. */
export const toBottom = (mulligans: number, players: Players) => Math.max(0, mulligans - (players > 2 ? 1 : 0));

let box = new Uint32Array(0), at = 0;
/** Número al azar entre 0 y n − 1, sin favorecer a ninguno. */
export function pick(n: number): number {
  const top = Math.floor(2 ** 32 / n) * n;
  for (;;) {
    if (at >= box.length) { box = crypto.getRandomValues(new Uint32Array(256)); at = 0; }
    const v = box[at++];
    if (v < top) return v % n;
  }
}
/** Baraja: cada carta acaba en un sitio y ninguna se repite ni se pierde. */
export function shuffle<T>(cards: readonly T[], rnd: (n: number) => number = pick): T[] {
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i--) { const j = rnd(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export type Zone = "hand" | "table" | "grave" | "exile" | "command";
/** Una prueba en marcha. Cada número es una copia del mazo, así dos copias iguales no se confunden. Los comandantes van detrás de las del mazo. */
export interface Game {
  size: number;
  chiefs: number;
  hand: number[];
  table: number[];
  grave: number[];
  exile: number[];
  command: number[];
  /** De arriba abajo. */
  library: number[];
  /** Cuántas de las primeras y de las últimas de la biblioteca ha colocado el usuario: esas sí se sabe dónde están. */
  raised: number;
  sunk: number;
  tapped: number[];
  /** Cartas de dos caras que enseñan la de detrás. */
  turned: number[];
  mulligans: number;
  /** 0 mientras se elige la mano. */
  turn: number;
  /** Las que han llegado en el último paso. */
  fresh: number[];
  back: Game | null;
}

export function deal(size: number, chiefs = 0, mulligans = 0): Game {
  const all = shuffle(Array.from({ length: size }, (_, i) => i));
  return { size, chiefs, hand: all.slice(0, HAND), library: all.slice(HAND), table: [], grave: [], exile: [], command: Array.from({ length: chiefs }, (_, i) => size + i), raised: 0, sunk: 0, tapped: [], turned: [], mulligans, turn: 0, fresh: [], back: null };
}
/** Siempre se vuelven a robar siete; lo que va al fondo se elige al quedarse con la mano. */
export const mulligan = (g: Game) => deal(g.size, g.chiefs, g.mulligans + 1);
/** Se puede cambiar de mano mientras quede al menos una carta con la que quedarse. */
export const canMulligan = (g: Game, s: Setup) => g.turn === 0 && toBottom(g.mulligans + 1, s.players) < g.hand.length;

/** Quita la de arriba y ajusta lo que se sabe de la biblioteca. */
function pop(g: Game): [number, Game] {
  const [top, ...library] = g.library, raised = Math.max(0, g.raised - 1);
  return [top, { ...g, library, raised, sunk: Math.min(g.sunk, library.length - raised) }];
}
export function draw(g: Game): Game {
  if (!g.library.length) return g;
  const [top, rest] = pop(g);
  return { ...rest, hand: [...g.hand, top], fresh: [top], back: g };
}
/** La de arriba, al cementerio. */
export function mill(g: Game): Game {
  if (!g.library.length) return g;
  const [top, rest] = pop(g);
  return { ...rest, grave: [...g.grave, top], fresh: [], back: g };
}
/** Se queda con la mano, deja «sink» al fondo en ese orden y empieza el primer turno. */
export function keep(g: Game, sink: number[], s: Setup): Game {
  const start: Game = { ...g, hand: g.hand.filter((c) => !sink.includes(c)), library: [...g.library, ...sink], sunk: sink.length, turn: 1, fresh: [], back: null };
  return drawsFirstTurn(s) ? { ...draw(start), back: null } : start;
}
/** Endereza todo y roba. */
export function nextTurn(g: Game): Game {
  const d = draw(g);
  return { ...d, turn: g.turn + 1, tapped: [], fresh: d === g ? [] : d.fresh, back: g };
}

const without = (l: number[], id: number) => (l.includes(id) ? l.filter((x) => x !== id) : l);
/** Saca una carta de donde esté. Al cambiar de zona se endereza y vuelve a su cara de delante. */
function lift(g: Game, id: number): Game {
  const at = g.library.indexOf(id);
  return { ...g, hand: without(g.hand, id), table: without(g.table, id), grave: without(g.grave, id), exile: without(g.exile, id), command: without(g.command, id), library: without(g.library, id),
    raised: at >= 0 && at < g.raised ? g.raised - 1 : g.raised, sunk: at >= 0 && at >= g.library.length - g.sunk ? g.sunk - 1 : g.sunk, tapped: without(g.tapped, id), turned: without(g.turned, id), fresh: [], back: g };
}
export const mix = (g: Game): Game => ({ ...g, library: shuffle(g.library), raised: 0, sunk: 0, fresh: [], back: g });
/** Mueve una carta. Si sale de la biblioteca es que se ha buscado, así que después se baraja. */
export function move(g: Game, id: number, to: Zone): Game {
  const searched = g.library.includes(id), l = lift(g, id), next = { ...l, [to]: [...l[to], id] };
  return searched ? { ...mix(next), back: g } : next;
}
export function toLibrary(g: Game, id: number, where: "top" | "bottom" | "mixed"): Game {
  const l = lift(g, id);
  if (where === "top") return { ...l, library: [id, ...l.library], raised: l.raised + 1 };
  const down = { ...l, library: [...l.library, id], sunk: l.sunk + 1 };
  return where === "bottom" ? down : { ...mix(down), back: g };
}
export const toggleTap = (g: Game, id: number): Game => ({ ...g, tapped: g.tapped.includes(id) ? without(g.tapped, id) : [...g.tapped, id], fresh: [], back: g });
export const turnOver = (g: Game, id: number): Game => ({ ...g, turned: g.turned.includes(id) ? without(g.turned, id) : [...g.turned, id], fresh: [], back: g });

/** Entre qué cartas está la próxima. Si el usuario la dejó arriba, o solo quedan las del fondo, se sabe cuál es. */
export function nextAmong(g: Game): number[] {
  if (g.raised > 0 || g.library.length <= g.sunk) return g.library.slice(0, 1);
  return g.library.slice(0, g.library.length - g.sunk);
}

const ALL = ["W", "U", "B", "R", "G"];
/** Qué colores da una tierra, según su texto en inglés. Las que buscan otra tierra o dependen del rival no dan ninguno por sí solas. */
export function landColors(text: string): string[] {
  const out = new Set<string>();
  for (const [, what] of text.matchAll(/\badd\b([^.\n"]*)/gi)) {
    for (const [, c] of what.matchAll(/\{([WUBRG])\}/g)) out.add(c);
    if (/any (one )?color|mana of any color/i.test(what) && !/could produce/i.test(what)) for (const c of ALL) out.add(c);
  }
  return ALL.filter((c) => out.has(c));
}
/** Cuántos símbolos de cada color piden los costes. Uno híbrido cuenta para sus dos colores. */
export function colorPips(cost: string | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [, s] of (cost ?? "").matchAll(/\{([^}]+)\}/g)) for (const c of ALL) if (s.split("/").includes(c)) out[c] = (out[c] ?? 0) + 1;
  return out;
}
