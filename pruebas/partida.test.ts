// node --experimental-strip-types pruebas/partida.test.ts [partidas]
import assert from "node:assert/strict";
import { readCard, type CardData, type CardDef } from "../src/lib/match/cards.ts";
import { aims, canAttack, canBlock, creatures, find, forecast, has, payment, permanent, play, powerOf, refuse, roll, start, toughnessOf, view, type Aim, type Match, type Side } from "../src/lib/match/engine.ts";
import { think } from "../src/lib/match/rival.ts";
import { HOUSE } from "../src/lib/match/house.ts";

let n = 0;
const ok = (what: string, a: unknown, b: unknown = true) => { n++; assert.deepEqual(a, b, what); };
const card = (name: string, cost: string, type: string, text = "", pt = ""): CardDef => { const [power, toughness] = pt.split("/"); return readCard({ key: name, name, mana_cost: cost, type_line: type, oracle_text: text, power: power || null, toughness: toughness || null } satisfies CardData); };

// ---------- leer cartas ----------
ok("bosque", [card("Forest", "", "Basic Land — Forest", "({T}: Add {G}.)").mana, card("Forest", "", "Basic Land — Forest", "({T}: Add {G}.)").support], [["G"], "auto"]);
ok("tierra doble girada", (({ mana, tappedIn, support }) => ({ mana, tappedIn, support }))(card("Paso", "", "Land", "This land enters tapped.\n{T}: Add {R} or {G}.")), { mana: ["R", "G"], tappedIn: true, support: "auto" });
ok("tierra con texto raro", card("Rara", "", "Land", "{T}: Add {C}.\n{1}, {T}: Do something strange.").support, "partial");
ok("tierra con habilidad", (({ support, abilities, mana }) => [support, mana, abilities.length, abilities[0].tap, abilities[0].cost.generic])(card("Rara", "", "Land", "{T}: Add {C}.\n{1}, {T}: Draw a card.")), ["auto", ["C"], 1, true, 1]);
ok("habilidades", card("A", "{G}", "Creature — X", "Flying, vigilance\nTrample (texto de ayuda)", "2/2").keywords, ["flying", "vigilance", "trample"]);
ok("criatura con texto", card("A", "{G}", "Creature — X", "When this creature enters, scry 2.", "2/2").support, "partial");
const reads: [string, string, unknown][] = [
  ["Instant", "Counter target spell.", [{ kind: "counter", target: { spell: "any" } }]],
  ["Instant", "Counter target creature spell.", [{ kind: "counter", target: { spell: "creature" } }]],
  ["Instant", "Return target creature to its owner's hand.", [{ kind: "bounce", target: { types: ["Creature"] } }]],
  ["Instant", "Destroy target creature with flying.", [{ kind: "destroy", target: { types: ["Creature"], flying: true } }]],
  ["Instant", "Destroy target artifact or enchantment.", [{ kind: "destroy", target: { types: ["Artifact", "Enchantment"] } }]],
  ["Instant", "Exile target nonland permanent.", [{ kind: "exile", target: { types: [], nonland: true } }]],
  ["Sorcery", "Draw two cards and you lose 2 life.", [{ kind: "draw", amount: 2 }, { kind: "lose", amount: 2 }]],
  ["Instant", "Creatures you control get +1/+1 and gain trample until end of turn.", [{ kind: "pump", power: 1, toughness: 1, keywords: ["trample"], to: "mine" }]],
  ["Instant", "Target creature you control gains flying until end of turn.", [{ kind: "pump", power: 0, toughness: 0, keywords: ["flying"], target: { types: ["Creature"], mine: true } }]],
  ["Sorcery", "All creatures get -2/-2 until end of turn.", [{ kind: "pump", power: -2, toughness: -2, keywords: [], to: "all" }]],
  ["Sorcery", "Create two 1/1 white Soldier creature tokens.", [{ kind: "token", amount: 2, power: 1, toughness: 1, name: "Soldado", keywords: [], color: "W" }]],
  ["Instant", "Untap target creature. It gets +1/+4 and gains reach until end of turn.", [{ kind: "untap", target: { types: ["Creature"] } }, { kind: "pump", power: 1, toughness: 4, keywords: ["reach"] }]],
  ["Instant", "Put two +1/+1 counters on target creature.", [{ kind: "counters", amount: 2, target: { types: ["Creature"] } }]],
];
for (const [type, text, want] of reads) ok(text, card("N", "{1}", type, text).effects, want);
// Lo que se parece pero no es lo mismo no se da por entendido.
for (const [type, text] of [["Instant", "Counter target spell unless its controller pays {2}."], ["Instant", "Destroy target creature. Its controller loses 2 life."], ["Instant", "Target creature gets +1/+1 until end of turn for each card in your hand."], ["Instant", "Destroy target nonblack creature."], ["Sorcery", "Each player draws a card."], ["Instant", "Choose one —\n• Draw a card.\n• You gain 3 life."], ["Sorcery", "Return target creature card from your graveyard to your hand."], ["Instant", "Destroy target creature an opponent controls with power 4 or greater."], ["Sorcery", "Create a 1/1 white Soldier creature token for each creature you control."], ["Instant", "Up to two target creatures each get +1/+1 until end of turn."]] as const) ok(`no se da por entendida: ${text}`, card("N", "{1}", type, text).support, "manual");
for (const text of ["When this creature enters, you may pay {2}. If you do, draw a card.", "Whenever another creature dies, draw a card.", "{1}, Discard a card: Draw a card.", "{T}: Draw a card. Activate only if you control three artifacts.", "This creature can't block unless you control a Goblin.", "Creatures you control get +1/+1 as long as it's your turn.", "Other Elves you control get +1/+1."]) ok(`con ayuda: ${text}`, card("N", "{1}", "Creature — X", text, "2/2").support, "partial");
ok("fuerza que no es número", (({ variable, support }) => [variable, support])(card("A", "{G}", "Creature — X", "", "*/*")), [true, "partial"]);
ok("daño", card("Descarga", "{R}", "Instant", "Descarga deals 3 damage to any target.").effects, [{ kind: "damage", amount: 3, target: { player: true, types: ["Creature", "Planeswalker"] } }]);
ok("daño y algo más, a mano", (({ support, effects }) => [support, effects])(card("Descarga", "{R}", "Instant", "Descarga deals 3 damage to any target.\nScry 1.")), ["manual", []]);
ok("refuerzo", card("B", "{G}", "Instant", "Target creature gets +3/+3 until end of turn.").support, "auto");
ok("con X", card("B", "{X}{R}", "Sorcery", "Draw a card.").support, "manual");
ok("dos caras", card("A // B", "{G}", "Creature — X // Land", "", "2/2").support, "manual");
ok("caminante de planos", card("P", "{G}", "Legendary Planeswalker — P", "+1: Draw a card.").support, "manual");
ok("dos objetivos, a mano", card("B", "{G}", "Instant", "Destroy target creature.\nTarget creature gets +1/+1 until end of turn.").support, "manual");

// ---------- mesas preparadas ----------
const F = card("Forest", "", "Basic Land — Forest", "({T}: Add {G}.)"), M = card("Mountain", "", "Basic Land — Mountain", "({T}: Add {R}.)"), D = card("Doble", "", "Land", "{T}: Add {R} or {G}.");
const body = (pt: string, text = "") => card(`C${pt}${text}`, "{G}", "Creature — X", text, pt);
/** Partida ya empezada con estas cartas en la mesa: turno 3, le toca al 0. */
function board(mine: CardDef[], theirs: CardDef[], hand: CardDef[] = [], foeHand: CardDef[] = []): Match {
  const fill = Array.from({ length: 20 }, () => F), a = [...mine, ...hand, ...fill], b = [...theirs, ...foeHand, ...fill], m = start(a, b, 0, 1);
  const side = (s: Side, from: number, t: number, h: number, all: number) => { const id = (i: number) => from + i; m.players[s] = { ...m.players[s], hand: Array.from({ length: h }, (_, i) => id(t + i)), library: Array.from({ length: all - t - h }, (_, i) => id(t + h + i)), kept: true }; for (let i = 0; i < t; i++) m.table.push({ ...permanent(id(i), s), sick: false }); };
  side(0, 0, mine.length, hand.length, a.length); side(1, a.length, theirs.length, foeHand.length, b.length);
  return Object.assign(m, { step: "main", waiting: 0, turn: 3 });
}
/** Ataca con las primeras y bloquea con esas parejas (posiciones en cada mesa). */
function fight(m: Match, attack: number[], pairs: [number, number][]): Match {
  const mine = m.table.filter((p) => p.side === 0).map((p) => p.id), theirs = m.table.filter((p) => p.side === 1).map((p) => p.id);
  let g = play(m, 0, { t: "attack", ids: attack.map((i) => mine[i]) });
  g = play(g, 1, { t: "block", pairs: pairs.map(([b, a]) => [theirs[b], mine[a]]) });
  g = play(g, 0, { t: "pass" });
  return play(g, 1, { t: "pass" });
}
/** Juega una carta y el otro la deja pasar. */
const cast = (m: Match, id: number, aim?: Aim): Match => settled(play(m, m.waiting, { t: "cast", id, ...(aim && { aim }) }));
/** Deja que pase todo lo que hay en marcha. */
const settled = (m: Match): Match => { while (m.step === "respond") m = play(m, m.waiting, { t: "pass" }); return m; };
const lives = (m: Match) => m.players.map((p) => p.life), left = (m: Match) => [creatures(m, 0).length, creatures(m, 1).length];

// ---------- combate ----------
ok("sin bloquear", lives(fight(board([body("3/3")], []), [0], [])), [20, 17]);
ok("mueren las dos", left(fight(board([body("2/2")], [body("2/2")]), [0], [[0, 0]])), [0, 0]);
ok("bloqueada no hace daño al jugador", lives(fight(board([body("5/5")], [body("1/1")]), [0], [[0, 0]])), [20, 20]);
ok("arrollar", lives(fight(board([body("5/5", "Trample")], [body("1/2")]), [0], [[0, 0]])), [20, 17]);
ok("arrollar con toque mortal", lives(fight(board([body("5/5", "Trample, deathtouch")], [body("1/6")]), [0], [[0, 0]])), [20, 16]);
ok("dañar primero", left(fight(board([body("2/1", "First strike")], [body("2/2")]), [0], [[0, 0]])), [1, 0]);
ok("dañar dos veces sin bloquear", lives(fight(board([body("2/2", "Double strike")], []), [0], [])), [20, 16]);
ok("dañar dos veces con arrollar", lives(fight(board([body("3/3", "Double strike, trample")], [body("1/3")]), [0], [[0, 0]])), [20, 17]);
ok("bloqueada sigue bloqueada aunque mate antes", lives(fight(board([body("3/3", "Double strike")], [body("1/1")]), [0], [[0, 0]])), [20, 20]);
ok("toque mortal", left(fight(board([body("1/1", "Deathtouch")], [body("6/6")]), [0], [[0, 0]])), [0, 0]);
ok("indestructible", left(fight(board([body("2/2", "Indestructible")], [body("6/6")]), [0], [[0, 0]])), [1, 1]);
ok("vínculo vital", lives(fight(board([body("3/3", "Lifelink")], []), [0], [])), [23, 17]);
ok("vigilancia no gira", find(play(board([body("3/3", "Vigilance")], []), 0, { t: "attack", ids: [0] }), 0)!.tapped, false);
ok("doble bloqueo mata a las que puede", left(fight(board([body("4/4")], [body("1/3"), body("1/1")]), [0], [[0, 0], [1, 0]])), [1, 0]);
ok("doble bloqueo mata a la atacante", left(fight(board([body("3/3")], [body("2/2"), body("2/2")]), [0], [[0, 0], [1, 0]])), [0, 1]);
ok("cuatro atacan a la vez", lives(fight(board([body("1/1"), body("1/1"), body("1/1"), body("1/1")], []), [0, 1, 2, 3], [])), [20, 16]);
{
  const m = board([body("2/2", "Flying"), body("2/2", "Menace"), body("2/2", "Defender")], [body("2/2"), body("2/2", "Reach"), body("2/2", "Flying")]);
  const [fl, me, de] = m.table, [no, re, vo] = m.table.slice(3);
  ok("volar solo lo paran volar y alcance", [no, re, vo].map((b) => canBlock(m, b, fl)), [false, true, true]);
  ok("defensor no ataca", [fl, me, de].map((a) => canAttack(m, a)), [true, true, false]);
  const g = play(m, 0, { t: "attack", ids: [me.id] });
  ok("amenaza con una", refuse(g, 1, { t: "block", pairs: [[no.id, me.id]] }) !== null);
  ok("amenaza con dos", refuse(g, 1, { t: "block", pairs: [[no.id, me.id], [re.id, me.id]] }), null);
  ok("bloquear a dos", refuse(g, 1, { t: "block", pairs: [[no.id, me.id], [no.id, me.id]] }) !== null);
}
{
  const m = board([], [], [body("3/3", "Haste"), body("3/3")]);
  m.table.push(...[0, 1].map((i) => ({ ...permanent(40 + i, 0), sick: false })));
  m.owner = m.owner.map((o, i) => (i === 40 || i === 41 ? 0 : o));
  let g = cast(m, 0); g = cast(g, 1);
  ok("prisa ataca al llegar", [find(g, 0)!, find(g, 1)!].map((p) => canAttack(g, p)), [true, false]);
  ok("las tierras quedan giradas", [find(g, 40)!.tapped, find(g, 41)!.tapped], [true, true]);
}

// ---------- maná ----------
{
  const rg = card("RG", "{R}{G}", "Creature — X", "", "2/2"), two = card("2G", "{2}{G}", "Creature — X", "", "3/3"), hyb = card("H", "{R/G}{R/G}", "Creature — X", "", "2/2");
  const m = board([D, F], [], [rg, two, hyb]);
  ok("la doble paga el rojo", payment(m, 0, 2)?.sort(), [0, 1]);
  ok("no llega", payment(m, 0, 3), null);
  ok("híbrido", payment(board([M, F], [], [hyb]), 0, 2)?.length, 2);
  ok("dos bosques no pagan rojo", payment(board([F, F], [], [rg]), 0, 2), null);
  ok("gasta antes la de un color", payment(board([D, F], [], [body("1/1")]), 0, 2), [1]);
  ok("tierras elegidas", [payment(board([D, F], [], [body("1/1")]), 0, 2, [0]), payment(board([D, F], [], [body("1/1")]), 0, 2, [0, 1])], [[0], null]);
  const sol = card("Sol", "{1}", "Artifact", "{T}: Add {C}{C}."), big = card("4", "{4}", "Creature — X", "", "4/4");
  ok("da dos de una vez", payment(board([sol, F, F], [], [big]), 0, 3)?.length, 3);
}

// ---------- hechizos ----------
{
  const bolt = card("Descarga", "{R}", "Instant", "Descarga deals 3 damage to any target."), grow = card("Brote", "{G}", "Instant", "Target creature gets +3/+3 until end of turn."), kill = card("Fin", "{G}", "Sorcery", "Destroy target creature.");
  let m = board([M, F, body("2/2")], [body("3/3"), body("2/2", "Hexproof")], [bolt, grow, kill]);
  const [a, h] = m.table.filter((p) => p.side === 1).map((p) => p.id);
  ok("antimaleficio", aims(m, 0, bolt.effects).some((x) => "creature" in x && x.creature === h), false);
  ok("mata a la 3/3", left(cast(m, 3, { creature: a })), [1, 1]);
  ok("daño al jugador", lives(cast(m, 3, { player: 1 })), [20, 17]);
  ok("va al cementerio", cast(m, 3, { player: 1 }).players[0].grave, [3]);
  ok("sin objetivo no se puede", refuse(m, 0, { t: "cast", id: 3 }) !== null);
  m = play(m, 0, { t: "attack", ids: [2] }); m = play(m, 1, { t: "block", pairs: [[a, 2]] });
  ok("un conjuro no vale en combate", refuse(m, 0, { t: "cast", id: 5, aim: { creature: a } }) !== null);
  m = cast(m, 4, { creature: 2 }); m = play(m, 0, { t: "pass" }); m = play(m, 1, { t: "pass" });
  ok("el refuerzo gana el combate", [!!find(m, 2), !!find(m, a)], [true, false]);
  m = play(m, 0, { t: "end" });
  ok("al acabar, el otro tiene la última ocasión", [m.step, m.waiting], ["final", 1]);
  m = play(m, 1, { t: "pass" });
  ok("el refuerzo se va al acabar el turno", toughnessOf(m, find(m, 2)!), 2);
}
// ---------- cartas a mano ----------
{
  const odd = card("Pacto", "{G}", "Sorcery", "Do something strange."), odder = body("2/2", "When this creature enters, scry 1."), calm = body("2/2", "Whenever this creature attacks, scry 1.");
  let m = board([F, F, body("1/1")], [body("3/3")], [odd, odder]);
  const foe = m.table.find((p) => p.side === 1)!.id;
  m = cast(m, 3);
  ok("se para a resolver", [m.step, m.pending?.id], ["resolve", 3]);
  ok("no se puede seguir sin resolver", refuse(m, 0, { t: "end" }) !== null);
  m = play(m, 0, { t: "tool", op: { do: "damage", id: foe, amount: 3 } }); m = play(m, 0, { t: "tool", op: { do: "life", side: 0, amount: 2 } });
  m = play(m, 0, { t: "tool", op: { do: "token", side: 0, name: "Lobo", power: 2, toughness: 2, keywords: [] } }); m = play(m, 0, { t: "tool", op: { do: "draw", side: 0, amount: 1 } });
  ok("ayudas", [!!find(m, foe), m.players[0].life, creatures(m, 0).length, m.players[0].hand.length], [false, 22, 2, 2]);
  const token = m.tokens[0];
  ok("una ficha que se va desaparece", (({ table, players }) => [table.some((p) => p.id === token), players[0].grave.includes(token)])(play(m, 0, { t: "tool", op: { do: "move", id: token, to: "grave" } })), [false, false]);
  m = play(m, 0, { t: "resolved" });
  ok("resuelta: al cementerio y sigue", [m.step, m.players[0].grave.includes(3)], ["main", true]);
  m = cast(m, 4);
  ok("la criatura con ayuda entra y avisa", [m.step, !!find(m, 4)], ["resolve", true]);
  ok("si no hay nada que hacer al llegar, no se para", [calm.support, calm.asks, cast(board([F], [], [calm]), 1).step], ["partial", false, "main"]);
  const shock = card("Paso", "", "Land — Forest", "As this land enters, you may pay 2 life."), t = play(board([], [], [shock]), 0, { t: "land", id: 0 });
  ok("una tierra que pide algo al llegar para", [t.step, t.pending?.id], ["resolve", 0]);
  const before = m.players[0].library.length, mixed = play(m, 0, { t: "tool", op: { do: "shuffle", side: 0 } });
  ok("barajar no pierde cartas", [mixed.players[0].library.length, new Set(mixed.players[0].library).size], [before, before]);
  ok("la partida anterior no cambia", board([F], []).players[0].life, 20);
}

// ---------- contestar ----------
{
  const no = card("Tachar", "{G}", "Instant", "Counter target spell."), bolt = card("Descarga", "{R}", "Instant", "Descarga deals 3 damage to any target."), grow = card("Brote", "{G}", "Instant", "Target creature gets +3/+3 until end of turn."), slow = card("Plan", "{G}", "Sorcery", "Draw a card."), flash = card("Pez", "{G}", "Creature — X", "Flash", "1/1"), firm = card("Firme", "{G}", "Creature — X", "This spell can't be countered.", "2/2");
  // Mesa del 0: bosque y una 2/2; mano: 2/2 y la que no se puede anular. Mesa del 1: tres tierras; mano: anular, descarga, conjuro, pez.
  const m = board([F, F, body("2/2")], [F, M, F], [body("2/2"), firm, grow], [no, bolt, slow, flash]), foe = m.players[1].hand;
  let g = play(m, 0, { t: "cast", id: 3 });
  ok("lo que se juega espera respuesta", [g.step, g.waiting, g.stack.length, !!find(g, 3)], ["respond", 1, 1, false]);
  ok("en respuesta valen instantáneos y destello, no conjuros", foe.map((id) => refuse(g, 1, { t: "cast", id, aim: id === foe[0] ? { spell: g.stack[0].n } : id === foe[1] ? { creature: 2 } : undefined }) === null), [true, true, false, true]);
  ok("si pasa, entra", [play(g, 1, { t: "pass" }).step, !!find(play(g, 1, { t: "pass" }), 3)], ["main", true]);
  g = play(g, 1, { t: "cast", id: foe[0], aim: { spell: g.stack[0].n } });
  ok("quien jugó puede volver a contestar", [g.step, g.waiting, g.stack.length], ["respond", 0, 2]);
  g = play(g, 0, { t: "pass" });
  ok("anulada: al cementerio y sigue el turno", [g.step, g.waiting, !!find(g, 3), g.players[0].grave, g.players[1].grave.length], ["main", 0, false, [3], 1]);
  g = play(m, 0, { t: "cast", id: 4 }); g = settled(play(g, 1, { t: "cast", id: foe[0], aim: { spell: g.stack[0].n } }));
  ok("la que no se puede anular entra", !!find(g, 4), true);
  // Descarga a la 2/2; en respuesta crece y se salva.
  g = Object.assign(board([F, body("2/2")], [M], [grow], [bolt]), { waiting: 1 as Side, active: 1 as Side });
  g = play(g, 1, { t: "cast", id: g.players[1].hand[0], aim: { creature: 1 } }); g = settled(play(g, 0, { t: "cast", id: 2, aim: { creature: 1 } }));
  ok("crecer en respuesta la salva", [!!find(g, 1), toughnessOf(g, find(g, 1)!), g.step, g.waiting], [true, 5, "main", 1]);
  g = settled(play(board([F, body("2/2")], [], [card("Aim", "{G}", "Instant", "Untap target creature. It gets +1/+4 until end of turn.")]), 0, { t: "cast", id: 2, aim: { creature: 1 } }));
  ok("«eso» es lo que eligió la orden anterior", powerOf(g, find(g, 1)!), 3);
  // Dos descargas a la misma: la segunda se queda sin objetivo.
  g = Object.assign(board([M, body("2/2")], [M], [bolt], [bolt]), { waiting: 1 as Side, active: 1 as Side });
  g = play(g, 1, { t: "cast", id: g.players[1].hand[0], aim: { creature: 1 } }); g = settled(play(g, 0, { t: "cast", id: 2, aim: { creature: 1 } }));
  ok("sin objetivo no hace nada", [g.log.some((e) => e.t === "resolve" && e.lost), g.players[1].grave.length, !!find(g, 1)], [true, 1, false]);
  // Defender antes de bloquear y al final del turno.
  g = play(board([body("3/3")], [F, M], [], [bolt, flash]), 0, { t: "attack", ids: [0] });
  const [b2, f2] = g.players[1].hand;
  ok("quitar a la que ataca acaba el combate", (({ step, waiting, fights }) => [step, waiting, fights.length])(settled(play(g, 1, { t: "cast", id: b2, aim: { creature: 0 } }))), ["main", 0, 0]);
  let h = settled(play(g, 1, { t: "cast", id: f2 }));
  ok("con destello puede bloquear al llegar", [h.step, refuse(h, 1, { t: "block", pairs: [[f2, 0]] })], ["block", null]);
  h = play(board([F], [F], [], [flash]), 0, { t: "end" }); h = settled(play(h, 1, { t: "cast", id: h.players[1].hand[0] }));
  ok("y jugarse al final del turno del otro", [h.step, creatures(h, 1).length, play(h, 1, { t: "pass" }).active], ["final", 1, 1]);
}
// ---------- habilidades ----------
{
  const smith = body("2/2", "{1}{R}, {T}: This creature deals 1 damage to any target."), badger = body("2/2", "{G}: This creature gets +2/+2 until end of turn."), bomb = body("1/1", "Sacrifice this creature: You gain 3 life."), pact = body("1/1", "{T}, Pay 2 life: Draw a card.");
  let m = board([M, M, smith, F, badger, bomb, pact], [body("1/1")]);
  const foe = m.table.at(-1)!.id;
  ok("pide objetivo", refuse(m, 0, { t: "use", id: 2, n: 0 }), "Elige un objetivo.");
  m = settled(play(m, 0, { t: "use", id: 2, n: 0, aim: { creature: foe } }));
  ok("girar para hacer daño", [!!find(m, foe), find(m, 2)!.tapped, m.table.filter((p) => p.tapped).length], [false, true, 3]);
  ok("no dos veces", refuse(m, 0, { t: "use", id: 2, n: 0, aim: { player: 1 } }), "Ya está girada.");
  m = settled(play(m, 0, { t: "use", id: 4, n: 0 })); ok("crece", powerOf(m, find(m, 4)!), 4);
  m = settled(play(m, 0, { t: "use", id: 5, n: 0 })); ok("sacrificar", [!!find(m, 5), m.players[0].life, m.players[0].grave], [false, 23, [5]]);
  m = settled(play(m, 0, { t: "use", id: 6, n: 0 })); ok("pagar vida", [m.players[0].life, m.players[0].hand.length], [21, 1]);
  const late = board([F, F], [], [body("1/1", "{T}: Draw a card.")]), l2 = cast(late, 2);
  ok("recién llegada no se puede girar", refuse(l2, 0, { t: "use", id: 2, n: 0 }), "Acaba de llegar: espera a tu próximo turno.");
}
{
  const elf = body("1/1", "When this creature enters, draw a card."), vamp = body("2/2", "Whenever this creature deals combat damage to a player, put a +1/+1 counter on it."), tree = body("1/1", "When this creature dies, create a 1/1 green Saproling creature token."), rider = body("2/2", "Whenever this creature attacks, it gets +2/+0 until end of turn."), hunter = body("2/2", "When this creature enters, it deals 1 damage to target creature an opponent controls.");
  const g = cast(board([F], [], [elf]), 1); ok("roba al llegar", [g.players[0].hand.length, g.step], [1, "main"]);
  let m = fight(board([vamp], []), [0], []); m = settled(m); ok("contador al hacer daño", powerOf(m, find(m, 0)!), 3);
  m = settled(fight(board([body("3/3")], [tree]), [0], [[0, 0]])); ok("al morir deja una ficha", [creatures(m, 1).length, m.tokens.length], [1, 1]);
  m = play(board([rider], []), 0, { t: "attack", ids: [0] }); ok("al atacar salta antes de bloquear", [m.step, settled(m).step, powerOf(settled(m), find(settled(m), 0)!)], ["respond", "block", 4]);
  let h = cast(board([F], [body("1/1"), body("1/1")], [hunter]), 1); const foes = creatures(h, 1).map((p) => p.id);
  ok("elige objetivo al llegar", [h.step, h.waiting, refuse(h, 0, { t: "target", aim: { creature: 1 } }) !== null], ["target", 0, true]);
  h = settled(play(h, 0, { t: "target", aim: { creature: foes[1] } })); ok("y lo mata", [h.step, creatures(h, 1).map((p) => p.id)], ["main", [foes[0]]]);
  h = cast(board([F], [], [hunter]), 1); ok("sin objetivo posible, sigue", [h.step, h.stack.length, h.queue.length], ["main", 0, 0]);
}
// ---------- las que refuerzan a otras ----------
{
  const lord = body("2/2", "Other creatures you control get +1/+1."), wings = card("Alas", "{G}", "Enchantment — Aura", "Enchant creature\nEnchanted creature gets +1/+1 and has flying."), axe = card("Hacha", "{G}", "Artifact — Equipment", "Equipped creature gets +2/+0 and has trample.\nEquip {1}"), kill = card("Fin", "{G}", "Instant", "Destroy target creature.");
  let m = board([lord, body("1/1"), F, F, F, F], [body("1/1")], [wings, axe, kill]);
  ok("refuerza a las otras, no a sí misma ni al rival", m.table.filter((p) => [0, 1, 9 + 20].includes(p.id)).map((p) => powerOf(m, p)), [2, 2, 1]);
  m = cast(m, 6, { creature: 1 }); ok("aura puesta", [find(m, 6)!.on, powerOf(m, find(m, 1)!), has(m, find(m, 1)!, "flying")], [1, 3, true]);
  m = cast(m, 7); m = settled(play(m, 0, { t: "use", id: 7, n: 0, aim: { creature: 1 } })); ok("equipo puesto", [find(m, 7)!.on, powerOf(m, find(m, 1)!), has(m, find(m, 1)!, "trample")], [1, 5, true]);
  m = cast(m, 8, { creature: 1 }); ok("si muere, el aura se va y el equipo se queda", [!!find(m, 6), find(m, 7)?.on, m.players[0].grave.sort()], [false, null, [1, 6, 8]]);
  const weak = board([lord, body("1/1")], []); find(weak, 1)!.damage = 1;
  ok("al irse quien refuerza, mueren las que aguantaban por ella", creatures(play(weak, 0, { t: "tool", op: { do: "move", id: 0, to: "grave" } }), 0).length, 0);
}
// ---------- saber antes de confirmar ----------
{
  const m = play(board([body("3/3"), body("2/2", "Trample")], [body("2/2"), body("4/4")]), 0, { t: "attack", ids: [0, 1] }), [x, y] = creatures(m, 1).map((p) => p.id);
  ok("sin bloquear", forecast(m, []), { dead: [], life: [0, -5] });
  ok("con dos bloqueos", (({ dead, life }) => [dead.sort((a, b) => a - b), life])(forecast(m, [[x, 1], [y, 0]])!), [[0, 1, x], [0, 0]]);
  ok("mirar no cambia la partida", [m.step, m.table.length], ["block", 4]);
  const pick = board([D, F], [], [body("1/1")]); ok("paga con la tierra señalada", [payment(pick, 0, 2), payment(pick, 0, 2, undefined, [0])], [[1], [0]]);
}

// ---------- partidas enteras ----------
const all = (m: Match) => [...m.players.flatMap((p) => [...p.library, ...p.hand, ...p.grave, ...p.exile]), ...m.table.map((p) => p.id), ...m.stack.filter((i) => i.kind === "spell").map((i) => i.id)].filter((id) => !m.tokens.includes(id)).sort((a, b) => a - b);
function whole(a: CardDef[], b: CardDef[], first: Side, seed: number, each?: (m: Match) => void) {
  let m = start(a, b, first, seed), steps = 0;
  const dice = [{ seed: seed * 7 + 1 }, { seed: seed * 7 + 2 }];
  while (m.step !== "over") {
    if (++steps > 6000) throw new Error(`Partida sin fin (semilla ${seed}, turno ${m.turn}, ${m.step})`);
    each?.(m);
    const s = m.waiting;
    m = play(m, s, think(view(m, s), s, dice[s]));
  }
  return m;
}
const games = Number(process.argv[2] ?? 2000), decks = Object.values(HOUSE).map((d) => d.cards.map(readCard));
ok("los mazos de la casa se juegan enteros solos", decks.every((d) => d.length === 60 && d.every((c) => c.support === "auto")));
let turns = 0, blind = 0; const won = [0, 0, 0], why: Record<string, number> = {}, t0 = performance.now();
for (let i = 0; i < games; i++) {
  const a = decks[i % decks.length], b = decks[((i / 3) | 0) % decks.length], total = 120;
  const m = whole(a, b, (i & 1) as Side, i + 1, i % 50 ? undefined : (g) => {
    const ids = all(g);
    assert.equal(ids.length, total, "se pierde o se repite una carta"); assert.equal(new Set(ids).size, total, "carta repetida");
    // Prueba de ceguera: con otras cartas en la mano y en la biblioteca del contrario, y su propia biblioteca en otro orden, decide lo mismo.
    const s = g.waiting, o = (1 - s) as Side, dice = { seed: g.turn * 31 + i }, twin: Match = { ...g, defs: [...g.defs], players: [{ ...g.players[0] }, { ...g.players[1] }] };
    const pool = [...g.players[o].hand, ...g.players[o].library], r = { seed: i + g.log.length }; for (let k = pool.length - 1; k > 0; k--) { const j = roll(r, k + 1); [pool[k], pool[j]] = [pool[j], pool[k]]; }
    twin.players[o].hand = pool.slice(0, g.players[o].hand.length); twin.players[o].library = pool.slice(g.players[o].hand.length); twin.players[s].library = [...g.players[s].library].reverse();
    for (const id of twin.players[o].library.slice(0, 5)) twin.defs[id] = body("9/9", "Flying"); twin.seed = 99;
    assert.deepEqual(think(view(twin, s), s, { ...dice }), think(view(g, s), s, { ...dice }), "el rival ha usado información que no puede ver"); blind++;
  });
  turns += m.turn; won[m.winner === null ? 2 : m.winner!]++;
  const end = m.log.at(-1)!; if (end.t === "end") why[end.why] = (why[end.why] ?? 0) + 1;
}
const ms = performance.now() - t0;
ok("misma semilla, misma partida", JSON.stringify(whole(decks[0], decks[1], 0, 5)) === JSON.stringify(whole(decks[0], decks[1], 0, 5)));
console.log(`partida: ${n} comprobaciones correctas y ${games} partidas enteras (${(turns / games).toFixed(1)} turnos de media, ${(ms / games).toFixed(1)} ms cada una). Gana ${won[0]}, pierde ${won[1]}, empata ${won[2]}. ${JSON.stringify(why)}. Ceguera: ${blind} decisiones iguales.`);
