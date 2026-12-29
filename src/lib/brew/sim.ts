// Dos simulaciones de un mazo de Commander. Ninguna juega el texto de las cartas al detalle: cada carta cuenta por lo que dice facts.ts.
//   Manos y robos: si el mazo arranca. Vale para todas las cartas.
//   Mesa de cuatro: quién queda por delante de quién. Es una aproximación y así hay que decirlo siempre.
import { does, type Fact } from "./facts";

export interface List { /** Las 99 (o 98), con repetidas. */ cards: Fact[]; /** Uno o dos comandantes. */ leads: Fact[] }

/** Números al azar que se pueden repetir: con la misma semilla sale la misma partida. */
export function dice(seed: number) {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type Rnd = () => number;
function shuffled<T>(list: readonly T[], rnd: Rnd): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0, x = out[i]; out[i] = out[j]; out[j] = x; }
  return out;
}

const isFast = (f: Fact) => f.cost <= 2 && (f.mana > 0 || f.fetch >= 1) && !f.land;
/** Mano inicial: se cambia si trae pocas tierras o demasiadas. El primer cambio es gratis; después va una carta al fondo por cada uno. */
function opening(all: readonly Fact[], rnd: Rnd): { hand: Fact[]; library: Fact[]; mulligans: number } {
  for (let m = 0; ; m++) {
    const deck = shuffled(all, rnd), hand = deck.slice(0, 7), lands = hand.filter((f) => f.land).length;
    if (m === 3 || (lands >= 3 && lands <= 5) || (lands === 2 && hand.some(isFast))) {
      const drop = Math.max(0, m - 1), library = deck.slice(7);
      for (let k = 0; k < drop; k++) {
        const spare = hand.filter((f) => f.land).length > 4;
        let worst = 0;
        for (let i = 1; i < hand.length; i++) if ((spare ? Number(hand[i].land) * 20 : 0) + (hand[i].land ? 0 : hand[i].cost) > (spare ? Number(hand[worst].land) * 20 : 0) + (hand[worst].land ? 0 : hand[worst].cost)) worst = i;
        library.push(hand.splice(worst, 1)[0]);
      }
      return { hand, library, mulligans: m };
    }
  }
}

/** Fuentes de maná: cuánto hay y de cuántas sale cada color. */
class Mana {
  total = 0;
  src = [0, 0, 0, 0, 0];
  add(n: number, bits: number) { this.total += n; for (let k = 0; k < 5; k++) if (bits & (1 << k)) this.src[k] += 1; }
  drop(n: number, bits: number) { this.total -= n; for (let k = 0; k < 5; k++) if (bits & (1 << k)) this.src[k] -= 1; }
  colors(f: Fact) { for (let k = 0; k < 5; k++) if (f.pips[k] > this.src[k]) return false; return true; }
}
/** Qué tierra jugar: la que da un color que falta y, en igualdad, la que entra enderezada. */
function bestLand(hand: readonly Fact[], mana: Mana, id: number, tight: boolean): number {
  let best = -1, score = -1;
  for (let i = 0; i < hand.length; i++) {
    const f = hand[i];
    if (!f.land) continue;
    let s = f.mana * 0.5 + (f.slow ? (tight ? -2 : 0.4) : 0);
    for (let k = 0; k < 5; k++) if (id & f.makes & (1 << k)) s += mana.src[k] === 0 ? 3 : mana.src[k] < 2 ? 1 : 0.2;
    if (s + 5 > score) { score = s + 5; best = i; }
  }
  return best;
}

export interface Starts {
  games: number;
  /** Partidas que arrancan bien: gastan al menos 9 de maná en los cinco primeros turnos y no se quedan con dos cartas atascadas por color. */ good: number;
  /** Maná gastado de media en esos cinco turnos. */ spent: number;
  /** Turno medio en el que se puede jugar el comandante (con 10 como tope). */ lead: number;
  /** Manos cambiadas de media. */ mulligans: number;
  /** De cada 100: con menos de tres fuentes de maná en el turno 4, con ocho tierras o más vistas de catorce cartas, y con cartas atascadas por color. */ short: number; flood: number; stuck: number;
}
export function starts(list: List, games: number, seed = 1): Starts {
  const id = list.leads.reduce((n, f) => n | f.id, 0), out: Starts = { games, good: 0, spent: 0, lead: 0, mulligans: 0, short: 0, flood: 0, stuck: 0 };
  for (let g = 0; g < games; g++) {
    const rnd = dice(seed * 7919 + g), { hand, library, mulligans } = opening(list.cards, rnd), mana = new Mana(), leads = list.leads.slice();
    let spent = 0, when = 10, at = 0, stuck = 0, few = false, lands = hand.filter((f) => f.land).length, seen = 7;
    for (let turn = 1; turn <= 7; turn++) {
      if (at < library.length) { const f = library[at++]; hand.push(f); seen++; if (f.land) lands++; }
      const k = bestLand(hand, mana, id, true);
      let late = 0;
      if (k >= 0) { const f = hand.splice(k, 1)[0]; mana.add(f.mana, f.makes); if (f.slow) late = f.mana; }
      let left = mana.total - late;
      if (when === 10 && leads.length && leads.every((f) => f.cost <= mana.total - late && mana.colors(f))) when = turn;
      // Primero lo que da maná; luego, lo más caro que se pueda.
      for (;;) {
        let best = -1, score = 0;
        for (let i = 0; i < hand.length; i++) { const f = hand[i]; if (f.land || f.cost > left || !mana.colors(f)) continue; const s = (f.mana > 0 || f.fetch >= 1 ? 20 - f.cost : 0) + f.cost + 0.1; if (s > score) { score = s; best = i; } }
        const lead = leads.findIndex((f) => f.cost <= left && mana.colors(f));
        if (lead >= 0 && leads[lead].cost + 1 > score) { left -= leads[lead].cost; if (turn <= 5) spent += leads[lead].cost; leads.splice(lead, 1); continue; }
        if (best < 0) break;
        const f = hand.splice(best, 1)[0];
        left -= f.cost;
        if (turn <= 5) spent += f.cost;
        if (f.mana > 0 && f.permanent) { mana.add(f.mana, f.makes); if (!f.creature) left += f.mana; }
        if (f.fetch >= 1) mana.add(f.fetch, id);
        if (f.ritual > 0) left += Math.min(f.ritual, 3);
        for (let n = Math.round(f.draw); n > 0 && at < library.length; n--) { const c = library[at++]; hand.push(c); if (c.land) lands++; seen++; }
      }
      if (turn === 4) few = mana.total < 3;
      if (turn === 5) stuck = hand.filter((f) => !f.land && f.cost <= mana.total && !mana.colors(f)).length;
    }
    out.spent += spent; out.lead += when; out.mulligans += mulligans;
    if (few) out.short++;
    if (stuck >= 2) out.stuck++;
    if (lands / seen > 0.55) out.flood++;
    if (spent >= 9 && stuck < 2) out.good++;
  }
  const pct = (n: number) => (n / games) * 100;
  return { games, good: pct(out.good), spent: out.spent / games, lead: out.lead / games, mulligans: out.mulligans / games, short: pct(out.short), flood: pct(out.flood), stuck: pct(out.stuck) };
}

// ---------- Mesa de cuatro ----------
interface Body { p: number; t: number; plus: number; ev: number; fly: boolean; sick: boolean; tapped: boolean; lead: number; f: Fact | null; hard: boolean }
/** Lo que vale una carta en la mano, sin mirar la mesa. Sirve para elegir qué buscar, qué recuperar y qué descartar. */
const worth = (f: Fact) => (f.land ? 1 : 1 + f.power * (1 + f.evasion * 0.6) + f.tough * 0.3 + f.draw * 2 + f.engine * 5 + f.kill * 4 + (f.wipe ? 6 : 0) + f.tokens * (f.tokenP + 0.5) + f.tokenEngine * (f.tokenP + 1) * 3 + f.burnEngine * 2.5 + f.burn * 0.5 + f.all * 4 + f.one + f.burst * 2 + (does(f, "counter") ? 4 : 0) + (does(f, "protect") ? 2.5 : 0) + (does(f, "turns") ? 6 : 0) + (f.mana + f.fetch) * 2);

const MAX_BODIES = 26;
class Seat {
  life = 40; hand: Fact[]; library: Fact[]; at = 0; mana = new Mana(); grave: Fact[] = []; bodies: Body[] = []; perms: Fact[] = [];
  /** Comandantes en la zona de mando y lo que cuesta de más volver a jugarlos. */ zone: { f: Fact; tax: number; k: number }[];
  /** Daño de comandante recibido de cada asiento. */ hurt = [0, 0, 0, 0, 0, 0, 0, 0];
  spare = 0; out = 0; drawAcc = 0; tokAcc = 0;
  all = 0; engine = 0; tokenEngine = 0; burnEngine = 0; gainEngine = 0; tokP = 1; tokT = 1; tokFly = false; id: number;
  readonly n: number;
  constructor(n: number, list: List, rnd: Rnd) { this.n = n; const o = opening(list.cards, rnd); this.hand = o.hand; this.library = o.library; this.zone = list.leads.map((f, k) => ({ f, tax: 0, k })); this.id = list.leads.reduce((a, f) => a | f.id, 0); }
  draw(n: number) { for (; n > 0 && this.at < this.library.length; n--) this.hand.push(this.library[this.at++]); }
  /** Suma lo que dan las permanentes en juego. */
  tally() {
    this.all = this.engine = this.tokenEngine = this.burnEngine = this.gainEngine = 0;
    const one = (f: Fact) => { if (f.all) this.all += f.lord ? f.all * this.share(f.lord) : f.all; this.engine += f.engine; if (f.tokenEngine) { this.tokenEngine += f.tokenEngine; this.tokP = Math.max(1, f.tokenP); this.tokT = Math.max(1, f.tokenT); this.tokFly = f.tokenFly; } this.burnEngine += f.burnEngine * (f.burnAll ? 1 : 0.5); this.gainEngine += f.gainEngine; };
    for (const f of this.perms) one(f);
    for (const b of this.bodies) if (b.f) one(b.f);
    this.all = Math.min(6, this.all); this.engine = Math.min(4, this.engine);
  }
  share(tribe: string) { let n = 0; for (const b of this.bodies) if (b.f && (b.f.changeling || b.f.tribes.includes(tribe))) n++; return this.bodies.length ? n / this.bodies.length : 0; }
  board() { let n = 0; for (const b of this.bodies) n += this.value(b); return n + this.perms.length * 0.5 + this.engine * 3 + this.burnEngine * 2 + this.tokenEngine * 3; }
  pow(b: Body) { return Math.max(0, b.p + b.plus + this.all); }
  tou(b: Body) { return b.t + b.plus + this.all; }
  value(b: Body) { const f = b.f; return this.pow(b) * (1 + b.ev * 0.5) + this.tou(b) * 0.3 + (f ? f.engine * 5 + f.tokenEngine * 5 + f.burnEngine * 3 + f.all * 4 + f.mana * 2 : 0) + (b.lead >= 0 ? 2 : 0); }
  enter(f: Fact, lead = -1) { if (this.bodies.length < MAX_BODIES) this.bodies.push({ p: f.power, t: Math.max(1, f.tough), plus: 0, ev: f.evasion, fly: f.evasion === 0.8, sick: !f.haste, tapped: false, lead, f, hard: f.tough2 }); if (f.mana > 0) this.mana.add(f.mana, f.makes); }
  tokens(n: number, p: number, t: number, fly: boolean) { for (; n > 0 && this.bodies.length < MAX_BODIES; n--) this.bodies.push({ p, t: Math.max(1, t), plus: 0, ev: fly ? 0.8 : 0, fly, sick: true, tapped: false, lead: -1, f: null, hard: false }); }
  /** Quita una criatura. El comandante vuelve a su zona y cuesta dos más. */
  lose(b: Body) {
    const i = this.bodies.indexOf(b);
    if (i < 0) return;
    this.bodies.splice(i, 1);
    if (b.f?.mana) this.mana.drop(b.f.mana, b.f.makes);
    if (b.lead >= 0) { const z = this.zone.find((x) => x.k === b.lead); if (z) z.tax += 2; else this.zone.push({ f: b.f!, tax: 2, k: b.lead }); } else if (b.f) this.grave.push(b.f);
  }
}

export interface Match { /** Para cada mazo, su puesto: 1 el que gana. */ place: number[]; rounds: number }
const ROUNDS = 22;

/** Juega una mesa. Los mazos se sientan en el orden que se da y empieza uno al azar. */
export function table(lists: List[], seed: number): Match {
  const rnd = dice(seed), seats = lists.map((l, n) => new Seat(n, l, rnd)), first = (rnd() * seats.length) | 0;
  let alive = seats.length, clock = 0, round = 0;
  const check = () => { for (const s of seats) if (!s.out && (s.life <= 0 || s.hurt.some((h) => h >= 21) || s.at >= s.library.length)) { s.out = ++clock; alive--; } };
  /** Un rival contrarresta lo importante si tiene con qué y maná sin gastar. */
  const stopped = (me: Seat, weight: number) => {
    if (weight < 7) return false;
    for (let k = 1; k < seats.length; k++) {
      const s = seats[(me.n + k) % seats.length];
      if (s.out || s.spare < 1) continue;
      const i = s.hand.findIndex((f) => does(f, "counter") && f.instant && f.cost <= s.spare && s.mana.colors(f));
      if (i >= 0 && rnd() < 0.65) { s.spare -= s.hand[i].cost; s.grave.push(s.hand.splice(i, 1)[0]); return true; }
    }
    return false;
  };
  const saved = (s: Seat) => {
    const i = s.hand.findIndex((f) => does(f, "protect") && f.instant && f.cost <= s.spare && s.mana.colors(f));
    if (i < 0) return false;
    s.spare -= s.hand[i].cost; s.grave.push(s.hand.splice(i, 1)[0]);
    return true;
  };

  for (round = 1; round <= ROUNDS && alive > 1; round++) for (let q = 0; q < seats.length && alive > 1; q++) {
    const me = seats[(first + q) % seats.length];
    if (me.out) continue;
    const foes = seats.filter((s) => s !== me && !s.out);
    for (const b of me.bodies) { b.sick = false; b.tapped = false; }
    me.tally();
    me.draw(1);
    me.drawAcc += me.engine; if (me.drawAcc >= 1) { const n = Math.floor(me.drawAcc); me.drawAcc -= n; me.draw(n); }
    me.tokAcc += me.tokenEngine; if (me.tokAcc >= 1) { const n = Math.min(4, Math.floor(me.tokAcc)); me.tokAcc -= n; me.tokens(n, me.tokP, me.tokT, me.tokFly); }
    if (me.burnEngine) for (const s of foes) s.life -= me.burnEngine;
    me.life += me.gainEngine;
    check(); if (alive < 2) break;

    const k = bestLand(me.hand, me.mana, me.id, round < 6);
    let late = 0;
    if (k >= 0) { const f = me.hand.splice(k, 1)[0]; me.mana.add(f.mana, f.makes); if (f.slow) late = f.mana; }
    // Las criaturas que dan maná recién llegadas todavía no lo dan.
    let left = me.mana.total - late, extra = false, burst = 0;

    for (let step = 0; step < 14; step++) {
      const near = foes.filter((s) => !s.out);
      if (!near.length) break;
      let danger: Body | null = null, owner: Seat | null = null, peak = 0, enemy = 0, thing: Fact | null = null, holder: Seat | null = null, prize = 0;
      for (const s of near) {
        for (const b of s.bodies) { const v = s.value(b); enemy += v; if (v > peak && !b.hard) { peak = v; danger = b; owner = s; } }
        for (const f of s.perms) { const v = f.engine * 6 + f.burnEngine * 4 + f.tokenEngine * 5 + f.all * 4; if (v > prize) { prize = v; thing = f; holder = s; } }
      }
      const own = me.bodies.reduce((n, b) => n + me.value(b), 0), poor = me.hand.length < 3 ? 1.5 : 1, crew = me.bodies.length;
      const urge = (f: Fact) => {
        let u = 0;
        if (f.mana > 0 || f.fetch >= 1) u += (round <= 4 ? 9 : round <= 7 ? 4 : 1) * Math.min(2, f.mana + f.fetch);
        if (f.creature || f.power > 0) u += f.power * (1 + f.evasion * 0.6) + f.tough * 0.4 + (f.haste ? 1 : 0) + (f.deadly ? 2 : 0);
        u += f.engine * 6 + f.tokenEngine * (f.tokenP + 1.5) * 2.2 + f.burnEngine * (f.burnAll ? 3.5 : 1.5) + f.gainEngine * 0.5 + f.gain * 0.15;
        u += f.draw * 2.6 * poor + f.tokens * (f.tokenP * 0.9 + 0.6) + f.all * Math.min(8, crew) * (f.lord ? me.share(f.lord) : 1) * 0.9;
        if (f.one) u += crew ? f.one * 1.1 : 0;
        if (f.burst) u += crew >= 3 ? f.burst * crew * 0.7 : 0;
        if (f.kill) { const v = Math.max(f.dmg >= 99 || (danger && owner && owner.tou(danger) <= f.dmg) ? peak : 0, f.wide ? prize : 0); u += v >= 4 ? Math.min(12, v) * Math.min(1.6, f.kill) * 0.8 : 0; }
        if (f.wipe) { const w = f.wipe >= 99 ? 1 : 0.6; const v = enemy * 0.45 * w - (f.onesided ? 0 : own * w); u += v > 6 ? v : f.creature ? 0 : -20; }
        if (f.burn) u += f.burn * (f.burnAll ? 0.5 * near.length : 0.35) + (near.some((s) => s.life <= f.burn) ? 12 : 0);
        if (does(f, "turns")) u += 6 + own * 0.4;
        if (does(f, "protect") && !f.instant) u += crew ? 2 : 0.5;
        if (does(f, "counter") && f.instant) u = Math.min(u, 0);
        if (does(f, "protect") && f.instant) u = Math.min(u, 0);
        return u;
      };
      let best = -1, score = 1.2, from = -1;
      for (let i = 0; i < me.hand.length; i++) { const f = me.hand[i]; if (f.land || f.cost > left || !me.mana.colors(f)) continue; const u = urge(f) + f.cost * 0.15; if (u > score) { score = u; best = i; } }
      for (let i = 0; i < me.zone.length; i++) { const z = me.zone[i]; if (z.f.cost + z.tax > left || !me.mana.colors(z.f)) continue; const u = urge(z.f) + 3 + z.f.cost * 0.15 - z.tax * 0.3; if (u > score) { score = u; from = i; best = -1; } }
      if (best < 0 && from < 0) break;
      // Con una respuesta en la mano, no se gasta el maná en algo flojo.
      if (score < 5 && round > 3 && me.hand.some((f) => (does(f, "counter") || does(f, "protect")) && f.instant && f.cost <= left && me.mana.colors(f))) break;
      const z = from >= 0 ? me.zone.splice(from, 1)[0] : null, f = z ? z.f : me.hand.splice(best, 1)[0];
      left -= f.cost + (z?.tax ?? 0);
      if (stopped(me, score)) { if (z) me.zone.push({ ...z, tax: z.tax + 2 }); else me.grave.push(f); continue; }

      if (f.creature || (f.power > 0 && f.permanent)) { me.enter(f, z ? z.k : -1); if (z) { me.zone = me.zone.filter((x) => x.k !== z.k); } } else if (f.permanent) { me.perms.push(f); if (f.mana > 0) { me.mana.add(f.mana, f.makes); left += f.mana; } if (z) me.zone.push({ ...z, tax: 99 }); } else me.grave.push(f);
      if (f.fetch >= 1) me.mana.add(f.fetch, me.id);
      if (f.ritual) left += Math.min(4, f.ritual);
      if (f.draw) {
        const n = Math.round(f.draw + (rnd() - 0.5) * 0.6);
        // Buscar o recuperar trae lo mejor que haya, no una carta al azar.
        if (does(f, "tutor") && n > 0) { let b = -1, w = 0; for (let i = me.at; i < me.library.length; i++) { const v = me.library[i].cost <= left + 4 ? worth(me.library[i]) : 0; if (v > w) { w = v; b = i; } } if (b >= 0) { const c = me.library[b]; me.library[b] = me.library[me.at]; me.at++; me.hand.push(c); } }
        else if (does(f, "recur") && me.grave.length && n > 0) { let b = 0; for (let i = 1; i < me.grave.length; i++) if (worth(me.grave[i]) > worth(me.grave[b])) b = i; if (me.grave[b] !== f) me.hand.push(me.grave.splice(b, 1)[0]); }
        else me.draw(n);
      }
      if (f.tokens) me.tokens(Math.round(f.tokens), f.tokenP, f.tokenT, f.tokenFly);
      if (f.one && me.bodies.length) { let b = me.bodies[0]; for (const x of me.bodies) if (me.value(x) > me.value(b)) b = x; b.plus += Math.min(5, f.one); if (does(f, "protect")) b.hard = true; }
      if (f.burst) burst = Math.max(burst, f.burst);
      if (f.gain) me.life += f.gain;
      if (f.burn && (!f.kill || peak < 4)) { if (f.burnAll) for (const s of near) s.life -= f.burn; else { let t = near[0]; for (const s of near) if (s.life < t.life) t = s; t.life -= f.burn; } }
      if (f.kill) for (let n = f.kill; n > 0; n--) {
        if (n < 1 && rnd() > n) break;
        if (f.wide && prize > peak && holder && thing) { const i = holder.perms.indexOf(thing); if (i >= 0 && !saved(holder)) { holder.perms.splice(i, 1); if (thing.mana) holder.mana.drop(thing.mana, thing.makes); holder.tally(); } prize = 0; continue; }
        let t: Body | null = null, o: Seat | null = null, v = 0;
        for (const s of near) for (const b of s.bodies) if (!b.hard && (f.dmg >= 99 || s.tou(b) <= f.dmg)) { const w = s.value(b); if (w > v) { v = w; t = b; o = s; } }
        if (t && o && v >= 3 && !saved(o)) { o.lose(t); o.tally(); if (does(f, "steal") && t.f) me.enter(t.f); }
      }
      if (f.wipe) for (const s of f.onesided ? near : [...near, me]) { if (s !== me && s.bodies.length > 2 && saved(s)) continue; for (const b of s.bodies.slice()) if (b.f !== f && !(b.hard && f.wipe < 99 && rnd() < 0.5) && (f.wipe >= 99 || s.tou(b) <= f.wipe)) s.lose(b); s.tally(); }
      if (does(f, "turns")) extra = true;
      me.tally();
      check();
      if (alive < 2) break;
    }
    me.spare = left;

    // ---------- Combate ----------
    for (let go = extra ? 2 : 1; go > 0 && alive > 1; go--) {
      const near = foes.filter((s) => !s.out), ready = me.bodies.filter((b) => (!b.sick || b.f?.haste) && !b.f?.wall && !b.tapped && me.pow(b) + burst > 0);
      if (!near.length || !ready.length) break;
      let threat = 0;
      for (const s of near) threat = Math.max(threat, s.bodies.reduce((n, b) => n + s.pow(b), 0));
      const afraid = threat >= me.life - 4;
      // A quién: a quien más daño le entre, y mejor si está bajo de vida o si es quien más manda.
      let foe = near[0], top = -1;
      for (const s of near) {
        const walls = s.bodies.filter((b) => !b.tapped).length;
        let through = 0, i = 0;
        for (const b of ready) { if (b.fly ? !s.bodies.some((x) => x.fly || x.f?.reach) : i++ >= walls || b.ev >= 0.5) through += me.pow(b) + burst; }
        const v = through * (1 + (40 - Math.min(40, s.life)) / 30) + (through >= s.life ? 100 : 0) + s.board() * 0.08;
        if (v > top) { top = v; foe = s; }
      }
      const guards = foe.bodies.filter((b) => !b.tapped), kill = ready.reduce((n, b) => n + me.pow(b) + burst, 0) >= foe.life + guards.reduce((n, b) => n + foe.tou(b), 0) * 0.5;
      const going = ready.filter((b) => {
        if (kill) return true;
        if (afraid && !b.f?.vigil && !b.fly) return false;
        const p = me.pow(b) + burst, t = me.tou(b) + burst;
        return b.ev >= 0.5 || !guards.some((g) => (foe.pow(g) >= t || g.f?.deadly) && foe.tou(g) > (b.f?.deadly ? 0 : p) - 0.5) || (b.f === null && rnd() < 0.3);
      }).sort((a, b) => me.pow(b) - me.pow(a));
      let pending = 0;
      for (const b of going) pending += me.pow(b) + burst;
      const free = guards.slice();
      for (const b of going) {
        if (!b.f?.vigil) b.tapped = true;
        const p = me.pow(b) + burst, t = me.tou(b) + burst, slip = b.fly ? false : rnd() < b.ev, can = slip ? [] : free.filter((g) => !b.fly || g.fly || g.f?.reach);
        let g: Body | null = null, w = 0;
        for (const x of can) {
          const kills = foe.pow(x) >= t || x.f?.deadly, dies = p >= foe.tou(x) || b.f?.deadly;
          let v = kills && !dies ? 10 : !dies ? 5 : kills ? me.value(b) - foe.value(x) : pending >= foe.life ? 3 - foe.value(x) * 0.1 : -1;
          if (x.lead >= 0 && dies) v -= 4;
          if (v > w) { w = v; g = x; }
        }
        const hit = p * (b.f?.strike ? 2 : 1);
        if (!g) { foe.life -= hit; if (b.f?.link) me.life += hit; if (b.lead >= 0) foe.hurt[me.n] += hit; pending -= 0; } else {
          pending -= p; free.splice(free.indexOf(g), 1);
          const kills = foe.pow(g) >= t || g.f?.deadly, dies = p >= foe.tou(g) || b.f?.deadly;
          if (b.ev === 0.35 && dies) foe.life -= Math.max(0, hit - foe.tou(g));
          if (kills && !b.hard) me.lose(b);
          if (dies && !g.hard) foe.lose(g);
        }
      }
      me.tally(); foe.tally(); check();
      burst = 0;
      if (go > 1) for (const b of me.bodies) { b.tapped = false; b.sick = false; }
    }
    // Más de siete cartas: se van las que menos valen.
    while (me.hand.length > 7) { let b = 0; for (let i = 1; i < me.hand.length; i++) if (worth(me.hand[i]) < worth(me.hand[b])) b = i; me.grave.push(me.hand.splice(b, 1)[0]); }
  }
  // Quien sigue en pie va por delante; entre ellos, por vida y mesa.
  const score = (s: Seat) => (s.out ? s.out - 1000 : Math.min(60, s.life) + s.board() * 1.5 + s.hand.length);
  const order = seats.map((s) => score(s)), place = order.map((v) => 1 + order.filter((x) => x > v).length);
  return { place, rounds: round };
}
