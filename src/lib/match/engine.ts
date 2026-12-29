// Las reglas de la partida. Cada jugada devuelve una partida nueva; nada de aquí guarda datos ni toca mazos ni colección.
import type { CardDef, Effect, Keyword } from "./cards.ts";

/** 0: la persona. 1: el rival. */
export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export interface Permanent {
  id: number; side: Side; tapped: boolean; /** Ha llegado este turno. */ sick: boolean;
  damage: number; /** Le ha hecho daño una criatura con toque mortal. */ doomed: boolean;
  /** Hasta el final del turno. */ bonus: [number, number]; /** Contadores y cambios que se quedan. */ extra: [number, number];
  /** Fuerza y resistencia puestas a mano, para las que no son un número. */ base: [number, number] | null;
}
export interface Player { life: number; /** De arriba abajo. */ library: number[]; hand: number[]; grave: number[]; exile: number[]; landPlayed: boolean; mulligans: number; kept: boolean; /** Ha robado sin tener cartas. */ empty: boolean }
export interface Fight { attacker: number; blockers: number[]; blocked: boolean }
/** keep: elegir mano. draw: robar. main: jugar cartas. block: decide quien defiende. tricks: última ocasión antes del daño. resolve: una carta que resuelve la persona. */
export type Step = "keep" | "draw" | "main" | "block" | "tricks" | "resolve" | "discard" | "over";
/** Lo que ha pasado, para el historial y para explicarlo. */
export type Event =
  | { t: "turn"; side: Side; turn: number } | { t: "draw"; side: Side; amount: number } | { t: "play"; side: Side; id: number; target?: Aim }
  | { t: "attack"; side: Side; ids: number[] } | { t: "block"; side: Side; pairs: [number, number][] }
  | { t: "hit"; from: number; to: Aim; amount: number } | { t: "die"; id: number; side: Side } | { t: "life"; side: Side; amount: number }
  | { t: "hand"; side: Side; what: string } | { t: "end"; winner: Side | null; why: "life" | "library" | "concede" };
export type Aim = { player: Side } | { creature: number };

export interface Match {
  /** Qué carta es cada número. Al rival le llega con huecos: ver «view». */
  defs: (CardDef | null)[]; /** De quién es cada carta. */ owner: Side[];
  players: [Player, Player]; table: Permanent[]; /** Números que son fichas: al salir de la mesa desaparecen. */ tokens: number[];
  first: Side; active: Side; turn: number; step: Step; /** A quién le toca decidir. */ waiting: Side;
  /** Ya se ha atacado este turno. */ fought: boolean; fights: Fight[]; /** Cuántos han pasado seguidos antes del daño. */ passes: number;
  /** La carta que está resolviendo la persona y a qué paso se vuelve. */ pending: { id: number; back: Step } | null;
  winner: Side | null | undefined; seed: number; log: Event[];
}
export type Action =
  | { t: "keep"; sink: number[] } | { t: "mulligan" } | { t: "draw" } | { t: "land"; id: number }
  | { t: "cast"; id: number; aim?: Aim; /** Tierras elegidas para pagar. Sin ellas elige la app. */ pay?: number[] }
  | { t: "attack"; ids: number[] } | { t: "block"; pairs: [blocker: number, attacker: number][] }
  | { t: "pass" } | { t: "end" } | { t: "discard"; ids: number[] } | { t: "concede" }
  | { t: "tool"; op: Tool } | { t: "resolved" };
/** Los botones con los que la persona resuelve lo que la app no sabe hacer. */
export type Tool =
  | { do: "life"; side: Side; amount: number } | { do: "draw"; side: Side; amount: number } | { do: "damage"; id: number; amount: number }
  | { do: "change"; id: number; power: number; toughness: number; stays: boolean } | { do: "set"; id: number; power: number; toughness: number }
  | { do: "tap"; id: number } | { do: "shuffle"; side: Side } | { do: "move"; id: number; to: "hand" | "grave" | "exile" | "top" | "bottom" | "table"; side?: Side }
  | { do: "token"; side: Side; name: string; power: number; toughness: number; keywords: Keyword[] };

export const HAND = 7, LIFE = 20;

/** Azar que se puede repetir: con la misma semilla sale la misma partida. */
export function roll(m: { seed: number }, n: number): number {
  m.seed = (m.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(m.seed ^ (m.seed >>> 15), 1 | m.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
}
function mix(m: { seed: number }, l: number[]): number[] {
  const out = [...l];
  for (let i = out.length - 1; i > 0; i--) { const j = roll(m, i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export function start(mine: CardDef[], theirs: CardDef[], first: Side, seed: number): Match {
  const src = { seed }, defs = [...mine, ...theirs];
  const seat = (from: number, n: number): Player => { const all = mix(src, Array.from({ length: n }, (_, i) => from + i)); return { life: LIFE, library: all.slice(HAND), hand: all.slice(0, HAND), grave: [], exile: [], landPlayed: false, mulligans: 0, kept: false, empty: false }; };
  const players: [Player, Player] = [seat(0, mine.length), seat(mine.length, theirs.length)];
  return { defs, owner: defs.map((_, i): Side => (i < mine.length ? 0 : 1)), players, table: [], tokens: [], first, active: first, turn: 1, step: "keep", waiting: first, fought: false, fights: [], passes: 0, pending: null, winner: undefined, seed: src.seed, log: [] };
}

// ---------- mirar la partida ----------
export const def = (m: Match, id: number): CardDef => m.defs[id]!;
export const has = (m: Match, p: Permanent, k: Keyword) => def(m, p.id).keywords.includes(k);
export const isCreature = (m: Match, p: Permanent) => def(m, p.id).kind === "creature";
export const powerOf = (m: Match, p: Permanent) => (p.base ? p.base[0] : def(m, p.id).power) + p.bonus[0] + p.extra[0];
export const toughnessOf = (m: Match, p: Permanent) => (p.base ? p.base[1] : def(m, p.id).toughness) + p.bonus[1] + p.extra[1];
export const find = (m: Match, id: number) => m.table.find((p) => p.id === id);
export const creatures = (m: Match, s: Side) => m.table.filter((p) => p.side === s && isCreature(m, p));

export const canAttack = (m: Match, p: Permanent) => p.side === m.active && isCreature(m, p) && !p.tapped && (!p.sick || has(m, p, "haste")) && !has(m, p, "defender");
/** Una criatura puede bloquear a otra. La amenaza se mira aparte, porque depende de cuántas bloqueen. */
export const canBlock = (m: Match, b: Permanent, a: Permanent) => b.side !== a.side && isCreature(m, b) && !b.tapped && (!has(m, a, "flying") || has(m, b, "flying") || has(m, b, "reach"));

const canTapFor = (m: Match, p: Permanent, s: Side) => p.side === s && !p.tapped && def(m, p.id).mana.length > 0 && (!isCreature(m, p) || !p.sick || has(m, p, "haste"));
/** Qué hay que girar para pagar una carta, o null si no llega. Se gastan antes las tierras de un solo color y las criaturas al final. */
export function payment(m: Match, s: Side, id: number, chosen?: number[]): number[] | null {
  const { cost } = def(m, id), all = m.table.filter((p) => canTapFor(m, p, s) && (!chosen || chosen.includes(p.id)));
  if (chosen && all.length !== new Set(chosen).size) return null;
  const rank = (p: Permanent) => (isCreature(m, p) ? 100 : 0) + def(m, p.id).mana.length;
  const units = all.sort((a, b) => rank(a) - rank(b) || a.id - b.id).flatMap((p) => Array.from({ length: def(m, p.id).amount }, () => p));
  // Reparte los símbolos de color: si el que hace falta ya paga otro, se intenta que ese otro use uno distinto.
  const owner = new Array<number>(units.length).fill(-1);
  const place = (pip: number, seen: Set<number>): boolean => {
    for (let u = 0; u < units.length; u++) {
      if (seen.has(u) || !cost.pips[pip].some((c) => def(m, units[u].id).mana.includes(c))) continue;
      seen.add(u);
      if (owner[u] < 0 || place(owner[u], seen)) { owner[u] = pip; return true; }
    }
    return false;
  };
  for (let i = 0; i < cost.pips.length; i++) if (!place(i, new Set())) return null;
  const used = new Set(units.filter((_, u) => owner[u] >= 0).map((p) => p.id));
  let left = cost.generic - units.filter((p, u) => owner[u] < 0 && used.has(p.id)).length;
  for (let u = 0; u < units.length && left > 0; u++) if (!used.has(units[u].id)) { used.add(units[u].id); left -= def(m, units[u].id).amount; }
  if (left > 0 || (chosen && used.size !== chosen.length)) return null;
  return [...used];
}
export const aimed = (d: CardDef): Extract<Effect, { target: string }> | undefined => d.effects.find((e): e is Extract<Effect, { target: string }> => "target" in e);
export function canAim(m: Match, s: Side, d: CardDef, aim: Aim): boolean {
  const e = aimed(d);
  if (!e) return false;
  if ("player" in aim) return e.target !== "creature";
  const p = find(m, aim.creature);
  return e.target !== "player" && !!p && isCreature(m, p) && (p.side === s || !has(m, p, "hexproof"));
}
export const aims = (m: Match, s: Side, d: CardDef): Aim[] => ([{ player: 0 }, { player: 1 }, ...m.table.map((p) => ({ creature: p.id }))] as Aim[]).filter((a) => canAim(m, s, d, a));

/** Por qué no se puede hacer una jugada, o null si se puede. */
export function refuse(m: Match, s: Side, a: Action): string | null {
  if (m.step === "over") return "La partida ha terminado.";
  if (a.t === "concede") return null;
  if (m.waiting !== s) return "Ahora decide el otro jugador.";
  const me = m.players[s];
  if (a.t === "tool") {
    if (s !== 0) return "El rival no usa ayudas.";
    if (m.step === "keep") return "Primero elige tu mano.";
    const id = "id" in a.op ? a.op.id : null;
    if (id !== null && a.op.do !== "move" && !find(m, id)) return "Esa carta no está en la mesa.";
    return null;
  }
  switch (a.t) {
    case "keep": return m.step !== "keep" ? "La mano ya está elegida." : new Set(a.sink).size !== me.mulligans || a.sink.length !== me.mulligans || !a.sink.every((c) => me.hand.includes(c)) ? `Elige ${me.mulligans} para poner debajo.` : null;
    case "mulligan": return m.step !== "keep" ? "La mano ya está elegida." : me.mulligans >= HAND - 1 ? "No puedes cambiar más veces." : null;
    case "draw": return m.step === "draw" ? null : "Ahora no toca robar.";
    case "land": return m.step !== "main" ? "Las tierras se juegan en tu fase principal." : !me.hand.includes(a.id) || def(m, a.id).kind !== "land" ? "Esa carta no es una tierra de tu mano." : me.landPlayed ? "Ya has jugado una tierra este turno." : null;
    case "cast": {
      if (!me.hand.includes(a.id)) return "Esa carta no está en tu mano.";
      const d = def(m, a.id);
      if (d.kind === "land") return "Las tierras se juegan sin pagar.";
      if (m.step !== "main" && !(m.step === "tricks" && d.kind === "instant")) return m.step === "tricks" ? "En medio del combate solo valen los instantáneos." : "Ahora no puedes jugar cartas.";
      if (!payment(m, s, a.id, a.pay)) return a.pay ? "Con esas tierras no se paga justo." : "No tienes maná suficiente.";
      if (aimed(d) && (!a.aim || !canAim(m, s, d, a.aim))) return "Elige un objetivo.";
      return null;
    }
    case "attack": return m.step !== "main" || m.fought ? "Ya no puedes atacar este turno." : !a.ids.length ? "Elige con quién atacas." : new Set(a.ids).size !== a.ids.length || !a.ids.every((id) => { const p = find(m, id); return p && canAttack(m, p); }) ? "Alguna de esas criaturas no puede atacar." : null;
    case "block": {
      if (m.step !== "block") return "Ahora no se bloquea.";
      if (new Set(a.pairs.map(([b]) => b)).size !== a.pairs.length) return "Cada criatura bloquea solo a una.";
      const by = new Map<number, number>();
      for (const [b, at] of a.pairs) {
        const bl = find(m, b), an = find(m, at);
        if (!bl || !an || !m.fights.some((f) => f.attacker === at) || bl.side !== s || !canBlock(m, bl, an)) return "Esa criatura no puede bloquear a esa otra.";
        by.set(at, (by.get(at) ?? 0) + 1);
      }
      for (const [at, n] of by) if (n < 2 && has(m, find(m, at)!, "menace")) return "Tiene amenaza: hacen falta dos o más para bloquearla.";
      return null;
    }
    case "pass": return m.step === "tricks" ? null : "Ahora no hay nada que pasar.";
    case "end": return m.step === "main" ? null : "Ahora no puedes terminar el turno.";
    case "discard": return m.step !== "discard" ? "Ahora no toca descartar." : new Set(a.ids).size !== me.hand.length - HAND || !a.ids.every((c) => me.hand.includes(c)) ? `Elige ${me.hand.length - HAND} para descartar.` : null;
    case "resolved": return m.step === "resolve" ? null : "No hay ninguna carta pendiente.";
  }
}

// ---------- hacer una jugada ----------
const copy = (m: Match): Match => ({ ...m, players: m.players.map((p) => ({ ...p, library: [...p.library], hand: [...p.hand], grave: [...p.grave], exile: [...p.exile] })) as [Player, Player], table: m.table.map((p) => ({ ...p })), fights: m.fights.map((f) => ({ ...f, blockers: [...f.blockers] })), log: [...m.log] });
const drop = (l: number[], id: number) => { const i = l.indexOf(id); if (i >= 0) l.splice(i, 1); };

function enter(m: Match, id: number, side: Side) {
  m.table.push({ id, side, tapped: def(m, id).tappedIn, sick: true, damage: 0, doomed: false, bonus: [0, 0], extra: [0, 0], base: null });
}
/** Saca una carta de donde esté. Una ficha que sale de la mesa deja de existir. */
function lift(m: Match, id: number): boolean {
  m.table = m.table.filter((p) => p.id !== id);
  m.fights = m.fights.filter((f) => f.attacker !== id).map((f) => ({ ...f, blockers: f.blockers.filter((b) => b !== id) }));
  for (const p of m.players) for (const z of [p.hand, p.library, p.grave, p.exile]) drop(z, id);
  return !m.tokens.includes(id);
}
const bury = (m: Match, id: number) => { if (lift(m, id)) m.players[m.owner[id]].grave.push(id); };

function drawFor(m: Match, s: Side, n: number) {
  const p = m.players[s];
  let got = 0;
  for (; got < n; got++) { const c = p.library.shift(); if (c === undefined) { p.empty = true; break; } p.hand.push(c); }
  if (got) m.log.push({ t: "draw", side: s, amount: got });
}
function lifeOf(m: Match, s: Side, amount: number) {
  if (!amount) return;
  m.players[s].life += amount;
  m.log.push({ t: "life", side: s, amount });
}
function hurt(m: Match, from: number, to: Aim, amount: number, deadly = false) {
  if (amount <= 0) return;
  m.log.push({ t: "hit", from, to, amount });
  if ("player" in to) return lifeOf(m, to.player, -amount);
  const p = find(m, to.creature);
  if (p) { p.damage += amount; if (deadly) p.doomed = true; }
}
/** Lo que las reglas hacen solas: muertes y final de la partida. */
function settle(m: Match) {
  const dead = m.table.filter((p) => {
    if (!isCreature(m, p) || (def(m, p.id).variable && !p.base)) return false;
    const t = toughnessOf(m, p);
    return t <= 0 || ((p.damage >= t || p.doomed) && !has(m, p, "indestructible"));
  });
  for (const p of dead) { m.log.push({ t: "die", id: p.id, side: p.side }); bury(m, p.id); }
  if (m.step === "over") return;
  const lost = m.players.map((p) => p.life <= 0 || p.empty);
  if (lost[0] || lost[1]) finish(m, lost[0] && lost[1] ? null : lost[0] ? 1 : 0, m.players.some((p) => p.life <= 0) ? "life" : "library");
}
function finish(m: Match, winner: Side | null, why: "life" | "library" | "concede") {
  Object.assign(m, { step: "over", winner, pending: null });
  m.log.push({ t: "end", winner, why });
}

function beginTurn(m: Match) {
  for (const p of m.table) if (p.side === m.active) { p.tapped = false; p.sick = false; }
  m.players[m.active].landPlayed = false;
  Object.assign(m, { fought: false, fights: [], passes: 0, waiting: m.active, step: m.turn === 1 ? "main" : "draw" });
  m.log.push({ t: "turn", side: m.active, turn: m.turn });
}
function endTurn(m: Match) {
  for (const p of m.table) { p.damage = 0; p.doomed = false; p.bonus = [0, 0]; }
  m.active = other(m.active); m.turn++;
  settle(m);
  if (m.step !== "over") beginTurn(m);
}

/** Reparte el daño de una pasada. Se calcula entero antes de aplicarlo, porque todo ocurre a la vez. */
function strike(m: Match, early: boolean) {
  const hits: { from: Permanent; to: Aim; amount: number }[] = [];
  const now = (p: Permanent) => { const first = has(m, p, "first strike"), twice = has(m, p, "double strike"); return early ? first || twice : !first || twice; };
  for (const f of m.fights) {
    const a = find(m, f.attacker), bl = f.blockers.map((b) => find(m, b)).filter((b): b is Permanent => !!b);
    if (a && now(a)) {
      let left = Math.max(0, powerOf(m, a));
      const lethal = (b: Permanent) => (has(m, a, "deathtouch") ? 1 : Math.max(1, toughnessOf(m, b) - b.damage));
      if (!f.blocked) hits.push({ from: a, to: { player: other(a.side) }, amount: left });
      else {
        // Primero las que mueren con menos daño, para acabar con todas las posibles.
        const order = [...bl].sort((x, y) => lethal(x) - lethal(y)), over = has(m, a, "trample");
        order.forEach((b, i) => { const n = i === order.length - 1 && !over ? left : Math.min(left, lethal(b)); if (n) hits.push({ from: a, to: { creature: b.id }, amount: n }); left -= n; });
        if (over && left) hits.push({ from: a, to: { player: other(a.side) }, amount: left });
      }
    }
    if (a) for (const b of bl) if (now(b)) hits.push({ from: b, to: { creature: a.id }, amount: Math.max(0, powerOf(m, b)) });
  }
  const gained: [number, number] = [0, 0];
  for (const h of hits) { hurt(m, h.from.id, h.to, h.amount, has(m, h.from, "deathtouch")); if (has(m, h.from, "lifelink")) gained[h.from.side] += h.amount; }
  lifeOf(m, 0, gained[0]); lifeOf(m, 1, gained[1]);
  settle(m);
}
function combat(m: Match) {
  const quick = m.fights.some((f) => [f.attacker, ...f.blockers].some((id) => { const p = find(m, id); return p && (has(m, p, "first strike") || has(m, p, "double strike")); }));
  if (quick) strike(m, true);
  if (m.step !== "over") strike(m, false);
  if (m.step !== "over") Object.assign(m, { step: "main", waiting: m.active, fights: [], passes: 0 });
}

function carryOut(m: Match, s: Side, id: number, aim?: Aim) {
  for (const e of def(m, id).effects) {
    if (e.kind === "draw") drawFor(m, s, e.amount);
    else if (e.kind === "gain") lifeOf(m, s, e.amount);
    else if (e.kind === "damage") hurt(m, id, aim!, e.amount);
    else {
      const p = aim && "creature" in aim ? find(m, aim.creature) : undefined;
      if (!p) continue;
      if (e.kind === "pump") p.bonus = [p.bonus[0] + e.power, p.bonus[1] + e.toughness];
      else if (!has(m, p, "indestructible")) { m.log.push({ t: "die", id: p.id, side: p.side }); bury(m, p.id); }
    }
  }
}

function tool(m: Match, op: Tool) {
  const p = "id" in op ? find(m, op.id) : undefined, say = (what: string) => m.log.push({ t: "hand", side: 0, what });
  const name = "id" in op ? m.defs[op.id]?.name ?? "" : "";
  switch (op.do) {
    case "life": lifeOf(m, op.side, op.amount); return;
    case "draw": drawFor(m, op.side, op.amount); return;
    case "damage": p!.damage = Math.max(0, p!.damage + op.amount); return say(`${op.amount} de daño a ${name}`);
    case "change": { const l = op.stays ? p!.extra : p!.bonus; l[0] += op.power; l[1] += op.toughness; return say(`${name}: ${op.power >= 0 ? "+" : ""}${op.power}/${op.toughness >= 0 ? "+" : ""}${op.toughness}`); }
    case "set": p!.base = [op.power, op.toughness]; return say(`${name} es ${op.power}/${op.toughness}`);
    case "shuffle": m.players[op.side].library = mix(m, m.players[op.side].library); return say(op.side === 0 ? "Barajas tu biblioteca" : "Barajas la biblioteca del rival");
    case "tap": p!.tapped = !p!.tapped; return say(`${name}: ${p!.tapped ? "girada" : "enderezada"}`);
    case "move": {
      const real = lift(m, op.id), home = m.players[m.owner[op.id]];
      if (op.to === "table") enter(m, op.id, op.side ?? 0);
      else if (real) { if (op.to === "top") home.library.unshift(op.id); else if (op.to === "bottom") home.library.push(op.id); else home[op.to].push(op.id); }
      return say(`${name}: ${{ hand: "a la mano", grave: "al cementerio", exile: "al exilio", top: "encima de la biblioteca", bottom: "debajo de la biblioteca", table: "a la mesa" }[op.to]}`);
    }
    case "token": {
      const id = m.defs.length;
      m.defs = [...m.defs, { key: `ficha-${id}`, name: op.name, kind: "creature", cost: { generic: 0, pips: [], x: 0, odd: false }, text: "", power: op.power, toughness: op.toughness, variable: false, keywords: op.keywords, mana: [], amount: 1, tappedIn: false, effects: [], support: "auto", asks: false }];
      m.owner = [...m.owner, op.side]; m.tokens = [...m.tokens, id];
      enter(m, id, op.side);
      return say(`Ficha: ${op.name} ${op.power}/${op.toughness}`);
    }
  }
}

/** Hace una jugada. Si no se puede, falla diciendo por qué: la pantalla pregunta antes con «refuse». */
export function play(prev: Match, s: Side, a: Action): Match {
  const no = refuse(prev, s, a);
  if (no) throw new Error(no);
  const m = copy(prev), me = m.players[s];
  switch (a.t) {
    case "concede": finish(m, other(s), "concede"); return m;
    case "mulligan": {
      const all = mix(m, [...me.hand, ...me.library]);
      Object.assign(me, { hand: all.slice(0, HAND), library: all.slice(HAND), mulligans: me.mulligans + 1 });
      return m;
    }
    case "keep":
      Object.assign(me, { hand: me.hand.filter((c) => !a.sink.includes(c)), library: [...me.library, ...a.sink], kept: true });
      if (m.players[other(s)].kept) beginTurn(m); else m.waiting = other(s);
      return m;
    case "draw": drawFor(m, s, 1); m.step = "main"; break;
    case "land":
      drop(me.hand, a.id); me.landPlayed = true; enter(m, a.id, s); m.log.push({ t: "play", side: s, id: a.id });
      if (def(m, a.id).asks) { m.pending = { id: a.id, back: m.step }; m.step = "resolve"; }
      break;
    case "cast": {
      const d = def(m, a.id), spell = d.kind === "instant" || d.kind === "sorcery";
      for (const id of payment(prev, s, a.id, a.pay)!) find(m, id)!.tapped = true;
      drop(me.hand, a.id);
      m.log.push({ t: "play", side: s, id: a.id, ...(a.aim && { target: a.aim }) });
      if (!spell) enter(m, a.id, s); else if (d.support === "auto") { carryOut(m, s, a.id, a.aim); me.grave.push(a.id); }
      // Una carta que la app no entiende nunca se da por resuelta: se para hasta que la persona dice que ya está.
      if (d.asks) { m.pending = { id: a.id, back: m.step }; m.step = "resolve"; }
      m.passes = 0;
      break;
    }
    case "resolved": {
      const { id, back } = m.pending!, k = def(m, id).kind;
      if ((k === "instant" || k === "sorcery") && !m.players.some((p) => [p.hand, p.library, p.grave, p.exile].some((z) => z.includes(id))) && !find(m, id)) m.players[m.owner[id]].grave.push(id);
      Object.assign(m, { step: back, pending: null });
      m.log.push({ t: "hand", side: s, what: `Efecto resuelto: ${def(m, id).name}` });
      break;
    }
    case "attack":
      for (const id of a.ids) { const p = find(m, id)!; if (!has(m, p, "vigilance")) p.tapped = true; }
      Object.assign(m, { fought: true, fights: a.ids.map((attacker) => ({ attacker, blockers: [], blocked: false })), step: "block", waiting: other(s) });
      m.log.push({ t: "attack", side: s, ids: [...a.ids] });
      break;
    case "block":
      m.fights = m.fights.map((f) => { const blockers = a.pairs.filter(([, at]) => at === f.attacker).map(([b]) => b); return { ...f, blockers, blocked: blockers.length > 0 }; });
      m.log.push({ t: "block", side: s, pairs: a.pairs.map((x) => [...x] as [number, number]) });
      Object.assign(m, { step: "tricks", waiting: m.active, passes: 0 });
      break;
    case "pass":
      if (++m.passes < 2) m.waiting = other(s); else combat(m);
      break;
    case "end":
      if (me.hand.length > HAND) { m.step = "discard"; break; }
      endTurn(m);
      return m;
    case "discard":
      me.hand = me.hand.filter((c) => !a.ids.includes(c)); me.grave.push(...a.ids);
      endTurn(m);
      return m;
    case "tool": tool(m, a.op); break;
  }
  // Si en medio de una carta a mano muere o pierde alguien, también cuenta. Sin atacantes no queda combate que esperar.
  settle(m);
  if (m.step === "tricks" && !m.fights.length) Object.assign(m, { step: "main", waiting: m.active, passes: 0 });
  return m;
}

const HIDDEN = -1;
/** La partida como la ve un jugador: sin la mano del otro ni el orden de ninguna biblioteca, y sin decir qué cartas faltan por salir. */
export function view(m: Match, s: Side): Match {
  const o = m.players[other(s)], me = m.players[s], secret = new Set([...o.hand, ...o.library, ...me.library]);
  const hide = (l: number[]) => l.map(() => HIDDEN);
  const players = [...m.players] as [Player, Player];
  players[s] = { ...me, library: hide(me.library) };
  players[other(s)] = { ...o, hand: hide(o.hand), library: hide(o.library) };
  return { ...m, defs: m.defs.map((d, id) => (secret.has(id) ? null : d)), players, seed: 0 };
}
