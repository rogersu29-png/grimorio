// Las reglas de la partida. Cada jugada devuelve una partida nueva; nada de aquí guarda datos ni toca mazos ni colección.
import { KEYWORDS, TOKEN, type Ability, type Boost, type CardDef, type Cost, type Effect, type Keyword, type Target, type Trigger } from "./cards.ts";

/** 0: la persona. 1: el rival. */
export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export interface Permanent {
  id: number; side: Side; tapped: boolean; /** Ha llegado este turno. */ sick: boolean;
  damage: number; /** Le ha hecho daño una criatura con toque mortal. */ doomed: boolean;
  /** Hasta el final del turno. */ bonus: [number, number]; gained: Keyword[]; /** Contadores y cambios que se quedan. */ extra: [number, number];
  /** Fuerza y resistencia puestas a mano, para las que no son un número. */ base: [number, number] | null;
  /** A qué criatura va puesta un aura o un equipo. */ on: number | null;
}
export interface Player { life: number; /** De arriba abajo. */ library: number[]; hand: number[]; grave: number[]; exile: number[]; landPlayed: boolean; mulligans: number; kept: boolean; /** Ha robado sin tener cartas. */ empty: boolean }
export interface Fight { attacker: number; blockers: number[]; blocked: boolean }
export type Aim = { player: Side } | { creature: number } | { spell: number };
/** Algo que está a punto de pasar: el otro jugador puede contestar antes. «n» lo distingue de los demás. */
export interface Item { n: number; kind: "spell" | "ability" | "trigger"; id: number; side: Side; effects: Effect[]; aim?: Aim; text: string }
/** keep: elegir mano. draw: robar. main: jugar cartas. respond: contestar a lo que hay en marcha. block: decide quien defiende. tricks: última ocasión antes del daño. final: última ocasión del turno. target: elegir objetivo de una habilidad que ha saltado. resolve: una carta que resuelve la persona. */
export type Step = "keep" | "draw" | "main" | "respond" | "target" | "block" | "tricks" | "final" | "resolve" | "discard" | "over";
/** Lo que ha pasado, para el historial, para moverlo en la mesa y para explicarlo. */
export type Event =
  | { t: "turn"; side: Side; turn: number } | { t: "draw"; side: Side; amount: number } | { t: "land"; side: Side; id: number }
  | { t: "cast"; side: Side; id: number; target?: Aim } | { t: "use"; side: Side; id: number; text: string; target?: Aim } | { t: "trigger"; side: Side; id: number; text: string }
  | { t: "resolve"; n: number; kind: Item["kind"]; side: Side; id: number; target?: Aim; /** Se queda sin objetivo. */ lost?: boolean } | { t: "stop"; id: number }
  | { t: "attack"; side: Side; ids: number[] } | { t: "block"; side: Side; pairs: [number, number][] }
  | { t: "hit"; from: number; to: Aim; amount: number } | { t: "pump"; id: number; power: number; toughness: number } | { t: "token"; side: Side; id: number }
  | { t: "die"; id: number; side: Side } | { t: "leave"; id: number; to: "hand" | "exile" } | { t: "life"; side: Side; amount: number }
  | { t: "hand"; side: Side; what: string } | { t: "end"; winner: Side | null; why: "life" | "library" | "concede" };

export interface Match {
  /** Qué carta es cada número. Al rival le llega con huecos: ver «view». */
  defs: (CardDef | null)[]; /** De quién es cada carta. */ owner: Side[];
  players: [Player, Player]; table: Permanent[]; /** Números que son fichas: al salir de la mesa desaparecen. */ tokens: number[];
  first: Side; active: Side; turn: number; step: Step; /** A quién le toca decidir. */ waiting: Side;
  /** Ya se ha atacado este turno. */ fought: boolean; fights: Fight[]; /** Cuántos han pasado seguidos antes del daño. */ passes: number;
  /** Lo que está en marcha; lo último es lo primero que ocurre. */ stack: Item[]; /** Habilidades que han saltado y aún no han entrado. */ queue: Item[]; count: number;
  /** A dónde se vuelve cuando no queda nada en marcha. */ back: { step: Step; waiting: Side } | null;
  /** La carta que está resolviendo la persona. */ pending: { id: number } | null;
  winner: Side | null | undefined; seed: number; log: Event[];
}
export type Action =
  | { t: "keep"; sink: number[] } | { t: "mulligan" } | { t: "draw" } | { t: "land"; id: number }
  | { t: "cast"; id: number; aim?: Aim; /** Tierras elegidas para pagar. Sin ellas elige la app. */ pay?: number[] }
  | { t: "use"; id: number; n: number; aim?: Aim; pay?: number[] } | { t: "target"; aim: Aim }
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
  return { defs, owner: defs.map((_, i): Side => (i < mine.length ? 0 : 1)), players, table: [], tokens: [], first, active: first, turn: 1, step: "keep", waiting: first, fought: false, fights: [], passes: 0, stack: [], queue: [], count: 0, back: null, pending: null, winner: undefined, seed: src.seed, log: [] };
}
export const permanent = (id: number, side: Side, d?: CardDef): Permanent => ({ id, side, tapped: !!d?.tappedIn, sick: true, damage: 0, doomed: false, bonus: [0, 0], gained: [], extra: [d?.counters ?? 0, d?.counters ?? 0], base: null, on: null });

// ---------- mirar la partida ----------
export const def = (m: Match, id: number): CardDef => m.defs[id]!;
export const find = (m: Match, id: number) => m.table.find((p) => p.id === id);
export const isCreature = (m: Match, p: Permanent) => def(m, p.id).kind === "creature";
export const creatures = (m: Match, s: Side) => m.table.filter((p) => p.side === s && isCreature(m, p));
/** Lo que le dan otras cartas: las que refuerzan a todas y las que lleva puestas. */
function gifts(m: Match, p: Permanent): Boost[] {
  const out: Boost[] = [];
  for (const q of m.table) {
    const d = def(m, q.id);
    if (d.anthem && q.side === p.side && !(d.anthem.other && q.id === p.id)) out.push(d.anthem);
    if (d.worn && q.on === p.id) out.push(d.worn);
  }
  return out;
}
export const has = (m: Match, p: Permanent, k: Keyword) => def(m, p.id).keywords.includes(k) || p.gained.includes(k) || gifts(m, p).some((b) => b.keywords.includes(k));
export const keysOf = (m: Match, p: Permanent) => KEYWORDS.filter((k) => has(m, p, k));
export const powerOf = (m: Match, p: Permanent) => gifts(m, p).reduce((n, b) => n + b.power, (p.base ? p.base[0] : def(m, p.id).power) + p.bonus[0] + p.extra[0]);
export const toughnessOf = (m: Match, p: Permanent) => gifts(m, p).reduce((n, b) => n + b.toughness, (p.base ? p.base[1] : def(m, p.id).toughness) + p.bonus[1] + p.extra[1]);

export const canAttack = (m: Match, p: Permanent) => p.side === m.active && isCreature(m, p) && !p.tapped && (!p.sick || has(m, p, "haste")) && !has(m, p, "defender");
/** Una criatura puede bloquear a otra. La amenaza se mira aparte, porque depende de cuántas bloqueen. */
export const canBlock = (m: Match, b: Permanent, a: Permanent) => b.side !== a.side && isCreature(m, b) && !b.tapped && !def(m, b.id).cantBlock && !def(m, a.id).unblockable && (!has(m, a, "flying") || has(m, b, "flying") || has(m, b, "reach"));

const canTapFor = (m: Match, p: Permanent, s: Side) => p.side === s && !p.tapped && def(m, p.id).mana.length > 0 && (!isCreature(m, p) || !p.sick || has(m, p, "haste"));
/** Qué hay que girar para pagar un coste, o null si no llega. Primero las que ha señalado la persona, luego las tierras de un solo color y al final las criaturas. */
export function pay(m: Match, s: Side, cost: Cost, chosen?: number[], except?: number, prefer: number[] = []): number[] | null {
  const all = m.table.filter((p) => p.id !== except && canTapFor(m, p, s) && (!chosen || chosen.includes(p.id)));
  if (chosen && all.length !== new Set(chosen).size) return null;
  const rank = (p: Permanent) => (prefer.includes(p.id) ? -1000 : 0) + (isCreature(m, p) ? 100 : 0) + def(m, p.id).mana.length + (def(m, p.id).abilities.length ? 10 : 0);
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
export const payment = (m: Match, s: Side, id: number, chosen?: number[], prefer?: number[]) => pay(m, s, def(m, id).cost, chosen, undefined, prefer);
/** Con qué se paga una habilidad, o null si ahora no se puede activar. */
export function payUse(m: Match, s: Side, id: number, n: number, chosen?: number[], prefer?: number[]): number[] | null {
  const p = find(m, id), a = p && def(m, id).abilities[n];
  if (!p || !a || p.side !== s || (a.tap && (p.tapped || (isCreature(m, p) && p.sick && !has(m, p, "haste")))) || m.players[s].life < a.life) return null;
  return pay(m, s, a.cost, chosen, a.tap || a.sacrifice ? id : undefined, prefer);
}

export type Aimed = Extract<Effect, { target?: Target }> & { target: Target };
export const aimed = (effects: Effect[]): Aimed | undefined => effects.find((e): e is Aimed => "target" in e && !!e.target);
export function canAim(m: Match, s: Side, effects: Effect[], aim: Aim): boolean {
  const t = aimed(effects)?.target;
  if (!t) return false;
  if ("player" in aim) return t.player === true || (t.player === "foe" && aim.player !== s);
  if ("spell" in aim) { const i = m.stack.find((x) => x.n === aim.spell && x.kind === "spell"), k = i && def(m, i.id).kind; return !!t.spell && !!i && (t.spell === "any" || (t.spell === "creature") === (k === "creature")); }
  const p = find(m, aim.creature);
  if (!p || !t.types) return false;
  const d = def(m, p.id), fights = m.fights.some((f) => f.attacker === p.id || f.blockers.includes(p.id));
  return (!t.types.length || t.types.some((x) => d.types.includes(x))) && (!t.mine || p.side === s) && (!t.foe || p.side !== s) && (!t.nonland || d.kind !== "land") && (!t.flying || has(m, p, "flying")) && (!t.tapped || p.tapped) && (!t.fighting || fights) && (!t.attacking || m.fights.some((f) => f.attacker === p.id))
    && (p.side === s || !has(m, p, "hexproof"));
}
export const aims = (m: Match, s: Side, effects: Effect[]): Aim[] => (aimed(effects) ? ([{ player: 0 }, { player: 1 }, ...m.table.map((p) => ({ creature: p.id })), ...m.stack.map((i) => ({ spell: i.n }))] as Aim[]).filter((a) => canAim(m, s, effects, a)) : []);

/** Momentos en los que se puede jugar un instantáneo. */
const QUICK: Step[] = ["main", "respond", "block", "tricks", "final"];
/** Por qué no se puede hacer una jugada, o null si se puede. */
export function refuse(m: Match, s: Side, a: Action): string | null {
  if (m.step === "over") return "La partida ha terminado.";
  if (a.t === "concede") return null;
  if (m.waiting !== s) return "Ahora decide el otro jugador.";
  const me = m.players[s];
  switch (a.t) {
    case "tool": {
      if (s !== 0) return "El rival no usa ayudas.";
      if (m.step === "keep") return "Primero elige tu mano.";
      return "id" in a.op && a.op.do !== "move" && !find(m, a.op.id) ? "Esa carta no está en la mesa." : null;
    }
    case "keep": return m.step !== "keep" ? "La mano ya está elegida." : new Set(a.sink).size !== me.mulligans || a.sink.length !== me.mulligans || !a.sink.every((c) => me.hand.includes(c)) ? `Elige ${me.mulligans} para poner debajo.` : null;
    case "mulligan": return m.step !== "keep" ? "La mano ya está elegida." : me.mulligans >= HAND - 1 ? "No puedes cambiar más veces." : null;
    case "draw": return m.step === "draw" ? null : "Ahora no toca robar.";
    case "land": return m.step !== "main" ? "Las tierras se juegan en tu fase principal." : !me.hand.includes(a.id) || def(m, a.id).kind !== "land" ? "Esa carta no es una tierra de tu mano." : me.landPlayed ? "Ya has jugado una tierra este turno." : null;
    case "cast": {
      if (!me.hand.includes(a.id)) return "Esa carta no está en tu mano.";
      const d = def(m, a.id);
      if (d.kind === "land") return "Las tierras se juegan sin pagar.";
      if (m.step !== "main" && !(QUICK.includes(m.step) && (d.kind === "instant" || d.keywords.includes("flash")))) return m.step === "draw" ? "Primero roba." : "Ahora solo valen los instantáneos.";
      if (!payment(m, s, a.id, a.pay)) return a.pay ? "Con esas tierras no se paga justo." : "No tienes maná suficiente.";
      return !aimed(d.effects) ? null : !aims(m, s, d.effects).length ? "No hay nada a lo que apuntar." : !a.aim || !canAim(m, s, d.effects, a.aim) ? "Elige un objetivo." : null;
    }
    case "use": {
      const p = find(m, a.id), b = p && def(m, a.id).abilities[a.n];
      if (!p || !b || p.side !== s) return "Esa habilidad no es tuya.";
      if (!QUICK.includes(m.step) || (b.slow && (m.step !== "main" || m.active !== s))) return b.slow ? "Solo se puede en tu fase principal." : "Ahora no se puede activar.";
      if (b.tap && p.tapped) return "Ya está girada.";
      if (b.tap && isCreature(m, p) && p.sick && !has(m, p, "haste")) return "Acaba de llegar: espera a tu próximo turno.";
      if (!payUse(m, s, a.id, a.n, a.pay)) return a.pay ? "Con esas tierras no se paga justo." : "No tienes maná suficiente.";
      return !aimed(b.effects) ? null : !aims(m, s, b.effects).length ? "No hay nada a lo que apuntar." : !a.aim || !canAim(m, s, b.effects, a.aim) ? "Elige un objetivo." : null;
    }
    case "target": return m.step !== "target" ? "Ahora no se elige objetivo." : canAim(m, s, m.queue[0].effects, a.aim) ? null : "Eso no vale como objetivo.";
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
    case "pass": return m.step === "tricks" || m.step === "respond" || m.step === "final" ? null : "Ahora no hay nada que pasar.";
    case "end": return m.step === "main" ? null : "Ahora no puedes terminar el turno.";
    case "discard": return m.step !== "discard" ? "Ahora no toca descartar." : new Set(a.ids).size !== me.hand.length - HAND || !a.ids.every((c) => me.hand.includes(c)) ? `Elige ${me.hand.length - HAND} para descartar.` : null;
    case "resolved": return m.step === "resolve" ? null : "No hay ninguna carta pendiente.";
  }
}

// ---------- hacer una jugada ----------
const copy = (m: Match): Match => ({ ...m, players: m.players.map((p) => ({ ...p, library: [...p.library], hand: [...p.hand], grave: [...p.grave], exile: [...p.exile] })) as [Player, Player], table: m.table.map((p) => ({ ...p })), fights: m.fights.map((f) => ({ ...f, blockers: [...f.blockers] })), stack: [...m.stack], queue: [...m.queue], log: [...m.log] });
const drop = (l: number[], id: number) => { const i = l.indexOf(id); if (i >= 0) l.splice(i, 1); };

/** Apunta las habilidades de una carta que saltan en este momento. */
function spark(m: Match, id: number, side: Side, when: Trigger["when"]) {
  for (const t of def(m, id).triggers) if (t.when === when) m.queue.push({ n: ++m.count, kind: "trigger", id, side, effects: t.effects, text: t.text });
}
function enter(m: Match, id: number, side: Side, on: number | null = null) {
  m.table.push({ ...permanent(id, side, def(m, id)), on });
  spark(m, id, side, "enters");
}
/** Saca una carta de donde esté. Una ficha que sale de la mesa deja de existir. */
function lift(m: Match, id: number): boolean {
  m.table = m.table.filter((p) => p.id !== id);
  for (const p of m.table) if (p.on === id && !def(m, p.id).aura) p.on = null;
  m.fights = m.fights.filter((f) => f.attacker !== id).map((f) => ({ ...f, blockers: f.blockers.filter((b) => b !== id) }));
  for (const p of m.players) for (const z of [p.hand, p.library, p.grave, p.exile]) drop(z, id);
  return !m.tokens.includes(id);
}
function die(m: Match, p: Permanent) {
  m.log.push({ t: "die", id: p.id, side: p.side });
  if (isCreature(m, p)) spark(m, p.id, p.side, "dies");
  if (lift(m, p.id)) m.players[m.owner[p.id]].grave.push(p.id);
}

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
  const p = "creature" in to ? find(m, to.creature) : undefined;
  if (p) { p.damage += amount; if (deadly) p.doomed = true; }
}
/** Lo que las reglas hacen solas: muertes, auras sin dueña y final de la partida. */
function settle(m: Match) {
  for (;;) {
    const dead = m.table.filter((p) => {
      // La que se deja en la mesa a mano no va puesta a nadie y se queda.
      if (def(m, p.id).aura) return p.on !== null && !find(m, p.on);
      if (!isCreature(m, p) || (def(m, p.id).variable && !p.base)) return false;
      const t = toughnessOf(m, p);
      return t <= 0 || ((p.damage >= t || p.doomed) && !has(m, p, "indestructible"));
    });
    if (!dead.length) break;
    // Puede cambiar a las demás (una que reforzaba al grupo): se vuelve a mirar.
    for (const p of dead) die(m, p);
  }
  if (m.step === "over") return;
  const lost = m.players.map((p) => p.life <= 0 || p.empty);
  if (lost[0] || lost[1]) finish(m, lost[0] && lost[1] ? null : lost[0] ? 1 : 0, m.players.some((p) => p.life <= 0) ? "life" : "library");
}
function finish(m: Match, winner: Side | null, why: "life" | "library" | "concede") {
  Object.assign(m, { step: "over", winner, pending: null, stack: [], queue: [], back: null });
  m.log.push({ t: "end", winner, why });
}

function beginTurn(m: Match) {
  for (const p of m.table) if (p.side === m.active) { p.tapped = false; p.sick = false; }
  m.players[m.active].landPlayed = false;
  Object.assign(m, { fought: false, fights: [], passes: 0, waiting: m.active, step: m.turn === 1 ? "main" : "draw" });
  m.log.push({ t: "turn", side: m.active, turn: m.turn });
  for (const p of [...m.table]) if (p.side === m.active) spark(m, p.id, p.side, "upkeep");
}
function endTurn(m: Match) {
  for (const p of m.table) { p.damage = 0; p.doomed = false; p.bonus = [0, 0]; p.gained = []; }
  m.active = other(m.active); m.turn++;
  settle(m);
  if (m.step !== "over") beginTurn(m);
}

/** Reparte el daño de una pasada. Se calcula entero antes de aplicarlo, porque todo ocurre a la vez. */
function strike(m: Match, early: boolean) {
  const hits: { from: Permanent; to: Aim; amount: number; deadly: boolean; drinks: boolean }[] = [];
  const now = (p: Permanent) => { const first = has(m, p, "first strike"), twice = has(m, p, "double strike"); return early ? first || twice : !first || twice; };
  const add = (from: Permanent, to: Aim, amount: number) => { if (amount > 0) hits.push({ from, to, amount, deadly: has(m, from, "deathtouch"), drinks: has(m, from, "lifelink") }); };
  for (const f of m.fights) {
    const a = find(m, f.attacker), bl = f.blockers.map((b) => find(m, b)).filter((b): b is Permanent => !!b);
    if (a && now(a)) {
      let left = Math.max(0, powerOf(m, a));
      const lethal = (b: Permanent) => (has(m, a, "deathtouch") ? 1 : Math.max(1, toughnessOf(m, b) - b.damage));
      if (!f.blocked) add(a, { player: other(a.side) }, left);
      else {
        // Primero las que mueren con menos daño, para acabar con todas las posibles.
        const order = [...bl].sort((x, y) => lethal(x) - lethal(y)), over = has(m, a, "trample");
        order.forEach((b, i) => { const n = i === order.length - 1 && !over ? left : Math.min(left, lethal(b)); add(a, { creature: b.id }, n); left -= n; });
        if (over) add(a, { player: other(a.side) }, left);
      }
    }
    if (a) for (const b of bl) if (now(b)) add(b, { creature: a.id }, Math.max(0, powerOf(m, b)));
  }
  const gained: [number, number] = [0, 0];
  for (const h of hits) { hurt(m, h.from.id, h.to, h.amount, h.deadly); if (h.drinks) gained[h.from.side] += h.amount; }
  lifeOf(m, 0, gained[0]); lifeOf(m, 1, gained[1]);
  for (const h of hits) if ("player" in h.to) spark(m, h.from.id, h.from.side, "hits");
  settle(m);
}
function combat(m: Match) {
  const quick = m.fights.some((f) => [f.attacker, ...f.blockers].some((id) => { const p = find(m, id); return p && (has(m, p, "first strike") || has(m, p, "double strike")); }));
  if (quick) strike(m, true);
  if (m.step !== "over") strike(m, false);
  if (m.step !== "over") Object.assign(m, { step: "main", waiting: m.active, fights: [], passes: 0 });
}

function makeToken(m: Match, side: Side, d: Partial<CardDef>) {
  const id = m.defs.length;
  m.defs = [...m.defs, { ...TOKEN, key: "ficha", ...d }]; m.owner = [...m.owner, side]; m.tokens = [...m.tokens, id];
  enter(m, id, side);
  m.log.push({ t: "token", side, id });
}
function change(m: Match, p: Permanent, power: number, toughness: number, stays: boolean, keywords: Keyword[] = []) {
  const l: [number, number] = stays ? p.extra : p.bonus;
  if (stays) p.extra = [l[0] + power, l[1] + toughness]; else { p.bonus = [l[0] + power, l[1] + toughness]; p.gained = [...p.gained, ...keywords]; }
  m.log.push({ t: "pump", id: p.id, power, toughness });
}
/** Hace lo que dice un hechizo o una habilidad. */
function carryOut(m: Match, i: Item) {
  const s = i.side, foe = other(s), hitOne = i.aim && "creature" in i.aim ? find(m, i.aim.creature) : undefined;
  for (const e of i.effects) {
    const group = "to" in e && e.to === "self" ? [find(m, i.id)] : "to" in e && e.to === "mine" ? creatures(m, s) : "to" in e && e.to === "all" ? [...creatures(m, 0), ...creatures(m, 1)] : [hitOne];
    switch (e.kind) {
      case "damage": { const by = find(m, i.id); hurt(m, i.id, e.to === "foe" ? { player: foe } : e.to === "you" ? { player: s } : i.aim!, e.amount, !!by && has(m, by, "deathtouch")); if (by && has(m, by, "lifelink")) lifeOf(m, s, e.amount); break; }
      case "pump": for (const p of group) if (p) change(m, p, e.power, e.toughness, false, e.keywords); break;
      case "counters": for (const p of group) if (p) change(m, p, e.amount, e.amount, true); break;
      case "destroy": if (hitOne && !has(m, hitOne, "indestructible")) die(m, hitOne); break;
      case "exile": case "bounce": if (hitOne) { const to = e.kind === "exile" ? "exile" : "hand"; m.log.push({ t: "leave", id: hitOne.id, to }); if (lift(m, hitOne.id)) m.players[m.owner[hitOne.id]][to].push(hitOne.id); } break;
      case "tap": case "untap": if (hitOne) hitOne.tapped = e.kind === "tap"; break;
      case "attach": { const me = find(m, i.id); if (me && hitOne) me.on = hitOne.id; break; }
      case "counter": { const x = i.aim && "spell" in i.aim ? i.aim.spell : -1, at = m.stack.findIndex((y) => y.n === x); if (at >= 0 && !def(m, m.stack[at].id).sure) { const [gone] = m.stack.splice(at, 1); m.log.push({ t: "stop", id: gone.id }); m.players[m.owner[gone.id]].grave.push(gone.id); } break; }
      case "draw": drawFor(m, s, e.amount); break;
      case "gain": lifeOf(m, s, e.amount); break;
      case "lose": lifeOf(m, s, -e.amount); break;
      case "drain": lifeOf(m, foe, -e.amount); break;
      case "token": for (let k = 0; k < e.amount; k++) makeToken(m, s, { name: e.name, power: e.power, toughness: e.toughness, keywords: e.keywords, cost: { generic: 0, pips: [[e.color]], x: 0, odd: false } }); break;
    }
  }
}
/** Ocurre lo último que se puso en marcha. */
function resolveTop(m: Match) {
  const i = m.stack.pop()!, d = def(m, i.id), need = aimed(i.effects), lost = !!need && !(i.aim && canAim(m, i.side, i.effects, i.aim));
  m.log.push({ t: "resolve", n: i.n, kind: i.kind, side: i.side, id: i.id, ...(i.aim && { target: i.aim }), ...(lost && { lost }) });
  if (i.kind !== "spell") { if (!lost) carryOut(m, i); return; }
  const spell = d.kind === "instant" || d.kind === "sorcery";
  if (lost) { m.players[m.owner[i.id]].grave.push(i.id); return; }
  // Una carta que la app no entiende nunca se da por resuelta: se para hasta que la persona dice que ya está.
  if (d.asks) m.pending = { id: i.id };
  if (spell) { carryOut(m, i); if (!d.asks) m.players[m.owner[i.id]].grave.push(i.id); }
  else enter(m, i.id, i.side, d.aura && i.aim && "creature" in i.aim ? i.aim.creature : null);
}
/** Quién decide ahora. Antes de seguir con el turno se atiende, por orden: cartas a mano, habilidades que han saltado y lo que hay en marcha. */
function advance(m: Match) {
  settle(m);
  if (m.step === "over") return;
  const hold = (step: Step, waiting: Side) => { m.back ??= { step: m.step, waiting: m.waiting }; m.step = step; m.waiting = waiting; };
  if (m.pending) return hold("resolve", 0);
  while (m.queue.length) {
    const i = m.queue[0];
    if (aimed(i.effects) && !i.aim) {
      if (aims(m, i.side, i.effects).length) return hold("target", i.side);
      m.queue.shift(); continue;
    }
    m.queue.shift(); m.stack.push(i);
    m.log.push({ t: "trigger", side: i.side, id: i.id, text: i.text });
  }
  if (m.stack.length) return hold("respond", other(m.stack.at(-1)!.side));
  if (m.back) { m.step = m.back.step; m.waiting = m.back.waiting; m.back = null; }
  // Sin atacantes no queda combate que esperar.
  if ((m.step === "tricks" || m.step === "block") && !m.fights.length) Object.assign(m, { step: "main", waiting: m.active, passes: 0 });
}

function tool(m: Match, op: Tool) {
  const p = "id" in op ? find(m, op.id) : undefined, say = (what: string) => m.log.push({ t: "hand", side: 0, what });
  const name = "id" in op ? m.defs[op.id]?.name ?? "" : "";
  switch (op.do) {
    case "life": lifeOf(m, op.side, op.amount); return;
    case "draw": drawFor(m, op.side, op.amount); return;
    case "damage": p!.damage = Math.max(0, p!.damage + op.amount); return say(`${op.amount} de daño a ${name}`);
    case "change": change(m, p!, op.power, op.toughness, op.stays); return say(`${name}: ${op.power >= 0 ? "+" : ""}${op.power}/${op.toughness >= 0 ? "+" : ""}${op.toughness}`);
    case "set": p!.base = [op.power, op.toughness]; return say(`${name} es ${op.power}/${op.toughness}`);
    case "shuffle": m.players[op.side].library = mix(m, m.players[op.side].library); return say(op.side === 0 ? "Barajas tu biblioteca" : "Barajas la biblioteca del rival");
    case "tap": p!.tapped = !p!.tapped; return say(`${name}: ${p!.tapped ? "girada" : "enderezada"}`);
    case "move": {
      const real = lift(m, op.id), home = m.players[m.owner[op.id]];
      if (op.to === "table") enter(m, op.id, op.side ?? 0);
      else if (real) { if (op.to === "top") home.library.unshift(op.id); else if (op.to === "bottom") home.library.push(op.id); else home[op.to].push(op.id); }
      return say(`${name}: ${{ hand: "a la mano", grave: "al cementerio", exile: "al exilio", top: "encima de la biblioteca", bottom: "debajo de la biblioteca", table: "a la mesa" }[op.to]}`);
    }
    case "token": makeToken(m, op.side, { name: op.name, power: op.power, toughness: op.toughness, keywords: op.keywords }); return say(`Ficha: ${op.name} ${op.power}/${op.toughness}`);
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
      drop(me.hand, a.id); me.landPlayed = true; m.log.push({ t: "land", side: s, id: a.id }); enter(m, a.id, s);
      if (def(m, a.id).asks) m.pending = { id: a.id };
      break;
    case "cast": {
      const d = def(m, a.id);
      for (const id of payment(prev, s, a.id, a.pay)!) find(m, id)!.tapped = true;
      drop(me.hand, a.id);
      m.log.push({ t: "cast", side: s, id: a.id, ...(a.aim && { target: a.aim }) });
      m.stack.push({ n: ++m.count, kind: "spell", id: a.id, side: s, effects: d.effects, ...(a.aim && { aim: a.aim }), text: "" });
      m.passes = 0;
      break;
    }
    case "use": {
      const b: Ability = def(m, a.id).abilities[a.n], p = find(m, a.id)!;
      for (const id of payUse(prev, s, a.id, a.n, a.pay)!) find(m, id)!.tapped = true;
      if (b.tap) p.tapped = true;
      m.log.push({ t: "use", side: s, id: a.id, text: b.text, ...(a.aim && { target: a.aim }) });
      if (b.life) lifeOf(m, s, -b.life);
      if (b.sacrifice) die(m, p);
      m.stack.push({ n: ++m.count, kind: "ability", id: a.id, side: s, effects: b.effects, ...(a.aim && { aim: a.aim }), text: b.text });
      m.passes = 0;
      break;
    }
    case "target": { const i = m.queue.shift()!; m.stack.push({ ...i, aim: a.aim }); m.log.push({ t: "trigger", side: i.side, id: i.id, text: i.text }); break; }
    case "resolved": {
      const { id } = m.pending!, k = def(m, id).kind;
      if ((k === "instant" || k === "sorcery") && !m.players.some((p) => [p.hand, p.library, p.grave, p.exile].some((z) => z.includes(id))) && !find(m, id)) m.players[m.owner[id]].grave.push(id);
      m.pending = null;
      m.log.push({ t: "hand", side: s, what: `Efecto resuelto: ${def(m, id).name}` });
      break;
    }
    case "attack":
      for (const id of a.ids) { const p = find(m, id)!; if (!has(m, p, "vigilance")) p.tapped = true; }
      Object.assign(m, { fought: true, fights: a.ids.map((attacker) => ({ attacker, blockers: [], blocked: false })), step: "block", waiting: other(s) });
      m.log.push({ t: "attack", side: s, ids: [...a.ids] });
      for (const id of a.ids) spark(m, id, s, "attacks");
      break;
    case "block":
      m.fights = m.fights.map((f) => { const blockers = a.pairs.filter(([, at]) => at === f.attacker).map(([b]) => b); return { ...f, blockers, blocked: blockers.length > 0 }; });
      m.log.push({ t: "block", side: s, pairs: a.pairs.map((x) => [...x] as [number, number]) });
      Object.assign(m, { step: "tricks", waiting: m.active, passes: 0 });
      break;
    case "pass":
      if (m.step === "respond") { resolveTop(m); m.passes = 0; }
      else if (m.step === "final") { if (m.players[m.active].hand.length > HAND) Object.assign(m, { step: "discard", waiting: m.active }); else endTurn(m); }
      else if (++m.passes < 2) m.waiting = other(s); else combat(m);
      break;
    case "end": Object.assign(m, { step: "final", waiting: other(s) }); break;
    case "discard":
      me.hand = me.hand.filter((c) => !a.ids.includes(c)); me.grave.push(...a.ids);
      endTurn(m);
      break;
    case "tool": tool(m, a.op); break;
  }
  advance(m);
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
/** Qué pasaría en el combate si nadie juega nada más, con lo que hay a la vista. */
export function forecast(m: Match, pairs?: [number, number][]): { dead: number[]; life: [number, number] } | null {
  try {
    let g = m;
    if (g.step === "block") g = play(g, g.waiting, { t: "block", pairs: pairs ?? [] });
    // Lo que ha saltado al bloquear se deja aparte: aquí solo cuenta el choque.
    g = { ...copy(g), stack: [], queue: [], back: null, step: "tricks", waiting: g.active, passes: 1 };
    const n = g.log.length, before = g.players.map((p) => p.life);
    g = play(g, g.waiting, { t: "pass" });
    return { dead: g.log.slice(n).flatMap((e) => (e.t === "die" ? [e.id] : [])), life: [g.players[0].life - before[0], g.players[1].life - before[1]] };
  } catch { return null; }
}
