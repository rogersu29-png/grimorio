// Cómo decide el rival. Solo recibe lo que vería una persona sentada en su sitio (ver «view»).
import { aimed, aims, canAttack, canBlock, creatures, def, find, has, HAND, other, payment, powerOf, refuse, roll, toughnessOf, type Action, type Aim, type Match, type Permanent, type Side } from "./engine.ts";
import { manaValue } from "./cards.ts";

export type Level = "beginner";

const wins = (m: Match, a: Permanent, b: Permanent) => (powerOf(m, a) >= toughnessOf(m, b) - b.damage || (has(m, a, "deathtouch") && powerOf(m, a) > 0)) && !has(m, b, "indestructible");
/** «a» mata a «b» sin morir. No mira segundas intenciones: es lo que ve un principiante. */
const beats = (m: Match, a: Permanent, b: Permanent) => wins(m, a, b) && (!wins(m, b, a) || (has(m, a, "first strike") && !has(m, b, "first strike") && !has(m, b, "double strike")));
const worth = (m: Match, p: Permanent) => powerOf(m, p) + toughnessOf(m, p);

/** Juega lo primero que puede pagar, ataca si parece seguro y bloquea poco. No prevé el turno del otro. */
export function beginner(m: Match, s: Side, dice: { seed: number }): Action {
  const me = m.players[s], foe = other(s), chance = (n: number) => roll(dice, 100) < n;
  switch (m.step) {
    case "keep": {
      const lands = me.hand.filter((c) => def(m, c).kind === "land").length;
      if ((lands < 2 || lands > 5) && me.mulligans < 2) return { t: "mulligan" };
      // Debajo van las más caras, o las tierras si le sobran.
      const order = [...me.hand].sort((a, b) => (lands > 4 ? Number(def(m, b).kind === "land") - Number(def(m, a).kind === "land") : 0) || manaValue(def(m, b).cost) - manaValue(def(m, a).cost));
      return { t: "keep", sink: order.slice(0, me.mulligans) };
    }
    case "draw": return { t: "draw" };
    case "discard": return { t: "discard", ids: [...me.hand].sort((a, b) => manaValue(def(m, b).cost) - manaValue(def(m, a).cost)).slice(0, me.hand.length - HAND) };
    case "main": {
      const land = me.hand.find((c) => def(m, c).kind === "land");
      if (land !== undefined && !me.landPlayed) return { t: "land", id: land };
      for (const id of me.hand) {
        const d = def(m, id);
        if (d.kind === "land" || d.support !== "auto" || !payment(m, s, id)) continue;
        if (!aimed(d)) return { t: "cast", id };
        const aim = pickAim(m, s, id);
        if (aim) return { t: "cast", id, aim };
      }
      if (!m.fought) {
        const wall = creatures(m, foe).filter((b) => !b.tapped);
        const ids = creatures(m, s).filter((a) => canAttack(m, a) && powerOf(m, a) > 0).filter((a) => !wall.some((b) => canBlock(m, b, a) && wins(m, b, a)) || chance(20)).map((a) => a.id);
        if (ids.length) return { t: "attack", ids };
      }
      return { t: "end" };
    }
    case "block": {
      const pairs: [number, number][] = [], free = new Set(creatures(m, s).filter((b) => !b.tapped).map((b) => b.id));
      const coming = m.fights.map((f) => find(m, f.attacker)!).sort((a, b) => powerOf(m, b) - powerOf(m, a));
      let danger = coming.reduce((n, a) => n + powerOf(m, a), 0);
      for (const a of coming) {
        if (has(m, a, "menace")) continue;
        const able = [...free].map((id) => find(m, id)!).filter((b) => canBlock(m, b, a)), good = able.find((b) => beats(m, b, a));
        // Si se muere, bloquea con lo que sea. Si no, solo cuando le sale bien, y a veces ni se fija.
        const b = danger >= me.life ? good ?? able.sort((x, y) => worth(m, x) - worth(m, y))[0] : good && chance(60) ? good : undefined;
        if (b) { pairs.push([b.id, a.id]); free.delete(b.id); danger -= powerOf(m, a); }
      }
      return { t: "block", pairs };
    }
    case "tricks":
      for (const id of me.hand) {
        const d = def(m, id), e = aimed(d);
        if (d.kind !== "instant" || d.support !== "auto" || e?.kind !== "pump" || !payment(m, s, id)) continue;
        for (const f of m.fights) for (const b of f.blockers) {
          const a = find(m, f.attacker), bl = find(m, b);
          if (!a || !bl) continue;
          const [mine, theirs] = a.side === s ? [a, bl] : [bl, a];
          if (!beats(m, mine, theirs) && toughnessOf(m, mine) + e.toughness > powerOf(m, theirs) && powerOf(m, mine) + e.power >= toughnessOf(m, theirs)) return { t: "cast", id, aim: { creature: mine.id } };
        }
      }
      return { t: "pass" };
    default: return { t: "pass" };
  }
}
function pickAim(m: Match, s: Side, id: number): Aim | null {
  const d = def(m, id), e = aimed(d)!, foe = other(s), able = aims(m, s, d);
  const theirs = able.flatMap((a) => ("creature" in a ? [find(m, a.creature)!] : [])).filter((p) => p.side === foe).sort((a, b) => worth(m, b) - worth(m, a));
  if (e.kind === "destroy") { const p = theirs.find((x) => !has(m, x, "indestructible")); return p ? { creature: p.id } : null; }
  if (e.kind === "damage") {
    const p = theirs.find((x) => e.amount >= toughnessOf(m, x) - x.damage && !has(m, x, "indestructible"));
    return p ? { creature: p.id } : e.target === "creature" ? null : { player: foe };
  }
  // Los refuerzos los guarda para el combate.
  return null;
}
/** La jugada del rival, siempre legal: si se equivocara, hace lo mínimo para que la partida siga. */
export function think(seen: Match, s: Side, dice: { seed: number }): Action {
  const a = beginner(seen, s, dice);
  if (!refuse(seen, s, a)) return a;
  return seen.step === "block" ? { t: "block", pairs: [] } : seen.step === "main" ? { t: "end" } : { t: "pass" };
}
