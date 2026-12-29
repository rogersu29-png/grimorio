// Lo que la partida dice con palabras: el texto de cada carta, el historial, la frase guía y la explicación del combate.
import { aims, def, forecast, HAND, type Aim, type Event, type Item, type Match, type Side } from "../lib/match/engine.ts";
import type { Ability, Boost, CardDef, Effect, Keyword, Target, When } from "../lib/match/cards.ts";

const KEY: Record<Keyword, [name: string, help: string]> = {
  flying: ["Vuela", "Solo la bloquean las que vuelan o tienen alcance."], reach: ["Alcance", "Puede bloquear a las que vuelan."],
  "first strike": ["Daña primero", "Hace su daño antes que las demás."], "double strike": ["Daña dos veces", "Hace daño antes y también a la vez que las demás."],
  trample: ["Arrolla", "El daño que sobra al bloquearla pasa al jugador."], deathtouch: ["Toque mortal", "Mata a cualquier criatura a la que haga daño."],
  lifelink: ["Vínculo vital", "Ganas tanta vida como daño hace."], vigilance: ["Vigilancia", "No se gira al atacar."], haste: ["Prisa", "Puede atacar nada más llegar."],
  menace: ["Amenaza", "Hacen falta dos o más para bloquearla."], defender: ["Defensor", "No puede atacar."], indestructible: ["Indestructible", "El daño no la mata."], hexproof: ["Antimaleficio", "El otro jugador no puede elegirla como objetivo."],
  flash: ["Destello", "La puedes jugar cuando valen los instantáneos, también en el turno del rival."],
};
/** La habilidad detrás de «gana». */
const GAIN: Record<Keyword, string> = { flying: "volar", reach: "alcance", "first strike": "dañar primero", "double strike": "dañar dos veces", trample: "arrollar", deathtouch: "toque mortal", lifelink: "vínculo vital", vigilance: "vigilancia", haste: "prisa", menace: "amenaza", defender: "defensor", indestructible: "indestructible", hexproof: "antimaleficio", flash: "destello" };
const MANA: Record<string, string> = { W: "blanco", U: "azul", B: "negro", R: "rojo", G: "verde", C: "incoloro" };
export const KINDS = { land: "Tierra", creature: "Criatura", instant: "Instantáneo", sorcery: "Conjuro", other: "Permanente" } as const;
/** Qué clase de carta es, con la palabra que se usa al jugar. */
export const kindText = (d: CardDef) => d.kind !== "other" ? KINDS[d.kind] : d.aura ? "Aura" : d.types.includes("Artifact") ? (d.worn ? "Equipo" : "Artefacto") : d.types.includes("Planeswalker") ? "Planeswalker" : d.types.includes("Enchantment") ? "Encantamiento" : "Permanente";
export const shortKeys = (l: Keyword[]) => l.map((k) => KEY[k][0]).join(", ");

const TYPES: Record<string, string> = { Creature: "una criatura", Artifact: "un artefacto", Enchantment: "un encantamiento", Land: "una tierra", Planeswalker: "un planeswalker" };
function targetText(t: Target): string {
  if (t.spell) return t.spell === "any" ? "un hechizo" : t.spell === "creature" ? "un hechizo de criatura" : "un hechizo que no sea de criatura";
  // «Cualquier objetivo» se dice como se piensa: criatura o jugador.
  const names = t.types && t.player && t.types.length > 1 ? t.types.filter((x) => x !== "Planeswalker") : t.types;
  const what = [...(names ? (names.length ? names.map((x) => TYPES[x]) : [t.nonland ? "un permanente que no sea tierra" : "un permanente"]) : []), ...(t.player ? [t.player === "foe" ? "tu rival" : "un jugador"] : [])];
  return what.length > 1 ? `${what.slice(0, -1).join(", ")} o ${what.at(-1)}` : `${what[0]}${t.tapped ? " girada" : ""}${t.attacking ? " que ataca" : t.fighting ? " que ataca o bloquea" : ""}${t.flying ? " que vuela" : ""}${t.mine ? " de las tuyas" : t.foe ? " de tu rival" : ""}`;
}
const keysText = (k: Keyword[]) => list(k.map((x) => GAIN[x]));
const boostText = (b: Pick<Boost, "power" | "toughness" | "keywords">, many = false) => [...(b.power || b.toughness ? [`${many ? "reciben" : "recibe"} ${sign(b.power)}/${sign(b.toughness)}`] : []), ...(b.keywords.length ? [`${many ? "ganan" : "gana"} ${keysText(b.keywords)}`] : [])].join(" y ");
/** Qué hace, en una frase que empieza en minúscula. */
export function effectText(e: Effect): string {
  const who = "target" in e && e.target ? targetText(e.target) : "to" in e && e.to === "mine" ? "todas tus criaturas" : "to" in e && e.to === "all" ? "todas las criaturas" : "to" in e && e.to === "self" ? "esta carta" : "esa criatura", many = "to" in e && (e.to === "mine" || e.to === "all");
  switch (e.kind) {
    case "damage": return `hace ${e.amount} de daño a ${e.to === "foe" ? "tu rival" : e.to === "you" ? "ti" : who}`;
    case "pump": return `${who} ${boostText(e, many)} hasta el final del turno`;
    case "counters": return `pone ${e.amount === 1 ? "un contador" : `${e.amount} contadores`} +1/+1 en ${who}`;
    case "destroy": return `destruye ${who}`;
    case "exile": return `exilia ${who}`;
    case "bounce": return `devuelve ${who} a la mano de su dueño`;
    case "tap": return `gira ${who}`;
    case "untap": return `endereza ${who}`;
    case "counter": return `anula ${who}`;
    case "attach": return `se pone en ${who}`;
    case "draw": return e.amount === 1 ? "robas una carta" : `robas ${e.amount} cartas`;
    case "gain": return `ganas ${some(e.amount, "vida", "vidas")}`;
    case "lose": return `pierdes ${some(e.amount, "vida", "vidas")}`;
    case "drain": return `tu rival pierde ${some(e.amount, "vida", "vidas")}`;
    case "token": return `llega${e.amount > 1 ? "n" : ""} ${e.amount === 1 ? "una ficha" : `${e.amount} fichas`} de ${e.name} ${e.power}/${e.toughness}${e.keywords.length ? ` con ${keysText(e.keywords)}` : ""}`;
  }
}
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
export const effectsText = (l: Effect[]) => cap(list(l.map(effectText)));
const WHEN: Record<When, string> = { enters: "Al llegar", dies: "Al morir", attacks: "Al atacar", hits: "Al hacer daño a un jugador en combate", upkeep: "Al empezar tu turno" };
/** Lo que cuesta activarla, aparte del maná, que se enseña con sus símbolos. */
export const extraCost = (a: Ability) => [...(a.tap ? ["girarla"] : []), ...(a.sacrifice ? ["sacrificarla"] : []), ...(a.life ? [`${a.life} vidas`] : [])];
const manaText = (a: Ability) => (a.cost.generic || a.cost.pips.length ? [`${[...(a.cost.generic ? [String(a.cost.generic)] : []), ...a.cost.pips.map((p) => MANA[p[0]])].join(" y ")} de maná`] : []);

export function cardText(d: CardDef): string[] {
  const out = d.keywords.map((k) => `${KEY[k][0]}. ${KEY[k][1]}`);
  if (d.unblockable) out.push("No se puede bloquear.");
  if (d.cantBlock) out.push("No puede bloquear.");
  if (d.sure) out.push("No se puede anular.");
  if (d.tappedIn) out.push("Llega girada.");
  if (d.counters) out.push(`Llega con ${d.counters === 1 ? "un contador" : `${d.counters} contadores`} +1/+1.`);
  if (d.mana.length) out.push(`Al girarla da ${d.amount > 1 ? `${d.amount} de maná` : "un maná"} ${d.mana.map((c) => MANA[c]).join(" o ")}.`);
  for (const e of d.effects) if (e.kind !== "attach") out.push(`${cap(effectText(e))}.`);
  if (d.worn) out.push(`La criatura que la lleva ${boostText(d.worn)}.`);
  if (d.anthem) out.push(`${d.anthem.other ? "Tus demás criaturas" : "Tus criaturas"} ${boostText(d.anthem, true)}.`);
  for (const t of d.triggers) out.push(`${WHEN[t.when]}, ${list(t.effects.map(effectText))}.`);
  for (const a of d.abilities) out.push(`${cap([...manaText(a), ...extraCost(a)].join(", ") || "Gratis")}: ${list(a.effects.map(effectText))}.`);
  if (d.kind === "instant") out.push("Vale en cualquier turno, también para contestar a tu rival.");
  return out.length ? out : ["Sin habilidades."];
}
/** Lo más importante de la carta en una línea, para leerla de paso. */
export const gist = (d: CardDef) => (d.kind === "land" ? "" : cardText({ ...d, keywords: [] })[0].replace("Sin habilidades.", shortKeys(d.keywords)));
const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const list = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l.at(-1)}`);
const name = (m: Match, id: number) => m.defs[id]?.name ?? "una carta";
const aimName = (m: Match, a: Aim) => ("player" in a ? (a.player === 0 ? "ti" : "tu rival") : "spell" in a ? name(m, spellOf(m, a.spell)) : name(m, a.creature));
/** La carta de un hechizo por su número en la cola. Si ya ha salido de ella, se busca en lo que ha pasado. */
const spellOf = (m: Match, n: number) => m.stack.find((i) => i.n === n)?.id ?? m.log.reduce((id, e) => (e.t === "resolve" && e.n === n ? e.id : id), -1);
export const itemText = (m: Match, i: Item) => `${i.side === 0 ? "Tuyo" : "Tu rival"}: ${name(m, i.id)}${i.kind === "spell" ? "" : `. ${effectsText(i.effects)}`}${i.aim ? ` → ${aimName(m, i.aim)}` : ""}`;

/** Una línea del historial, o null si no aporta nada. */
export function tell(m: Match, e: Event): string | null {
  const you = "side" in e && e.side === 0;
  switch (e.t) {
    case "turn": return you ? `Turno ${e.turn}: te toca` : `Turno ${e.turn}: le toca a tu rival`;
    case "draw": return `${you ? "Robas" : "Tu rival roba"} ${some(e.amount, "carta", "cartas")}.`;
    case "land": case "cast": return `${you ? "Juegas" : "Tu rival juega"} ${name(m, e.id)}${"target" in e && e.target ? ` y ${you ? "eliges" : "elige"} a ${aimName(m, e.target)}` : ""}.`;
    case "use": return `${you ? "Activas" : "Tu rival activa"} ${name(m, e.id)}${e.target ? ` y ${you ? "eliges" : "elige"} a ${aimName(m, e.target)}` : ""}.`;
    case "trigger": return `Salta la habilidad de ${name(m, e.id)}.`;
    case "resolve": return e.lost ? `${name(m, e.id)} se queda sin objetivo y no hace nada.` : null;
    case "stop": return `${name(m, e.id)} queda anulada.`;
    case "token": return `Llega una ficha de ${name(m, e.id)}.`;
    case "leave": return `${name(m, e.id)} ${e.to === "hand" ? "vuelve a la mano" : "va al exilio"}.`;
    case "pump": return null;
    case "attack": return `${you ? "Atacas" : "Tu rival ataca"} con ${list(e.ids.map((id) => name(m, id)))}.`;
    case "block": return e.pairs.length ? e.pairs.map(([b, a]) => `${name(m, b)} bloquea a ${name(m, a)}.`).join(" ") : you ? "No bloqueas." : "Tu rival no bloquea.";
    case "hit": return "creature" in e.to ? `${name(m, e.from)} hace ${e.amount} de daño a ${name(m, e.to.creature)}.` : null;
    case "die": return `${name(m, e.id)} muere.`;
    case "life": return e.amount > 0 ? `${you ? "Ganas" : "Tu rival gana"} ${some(e.amount, "vida", "vidas")}.` : `${you ? "Pierdes" : "Tu rival pierde"} ${some(-e.amount, "vida", "vidas")}.`;
    case "hand": return e.what;
    case "end": return e.winner === null ? "Empate." : e.winner === 0 ? "Has ganado." : "Ha ganado tu rival.";
  }
}

export interface Lesson { title: string; lines: string[]; cards: number[] }
/** Qué ha pasado en un combate y por qué, solo con lo que ha ocurrido de verdad. */
export function explain(before: Match, events: Event[], attacker: Side): Lesson | null {
  const hits = events.filter((e) => e.t === "hit"), dead = new Set(events.flatMap((e) => (e.t === "die" ? [e.id] : [])));
  if (!hits.length) return null;
  const lines: string[] = [], cards: number[] = [], mine = attacker === 0;
  for (const f of before.fights.filter((x) => x.blockers.length)) {
    const a = f.attacker, da = def(before, a);
    cards.push(a, ...f.blockers);
    const fallen = f.blockers.filter((b) => dead.has(b)), who = list(f.blockers.map((b) => name(before, b)));
    lines.push(`${who} ${f.blockers.length > 1 ? "bloquean" : "bloquea"} a ${da.name}. ${dead.has(a) && fallen.length ? `Mueren ${list([da.name, ...fallen.map((b) => name(before, b))])}.` : dead.has(a) ? `Muere ${da.name}: recibe más daño del que aguanta.` : fallen.length ? `${fallen.length > 1 ? "Mueren" : "Muere"} ${list(fallen.map((b) => name(before, b)))} y ${da.name} sobrevive.` : "Ninguna recibe daño suficiente para morir."}`);
    if (da.keywords.includes("trample") && hits.some((h) => h.from === a && "player" in h.to)) lines.push(`${da.name} arrolla: lo que sobra pasa ${mine ? "a tu rival" : "a ti"}.`);
  }
  const face = hits.reduce((n, h) => n + ("player" in h.to ? h.amount : 0), 0), free = before.fights.filter((f) => !f.blocked);
  if (free.length) { lines.push(`${list(free.map((f) => name(before, f.attacker)))} ${free.length > 1 ? "pasan" : "pasa"} sin bloqueo.`); if (!cards.length) cards.push(...free.slice(0, 2).map((f) => f.attacker)); }
  if (face) lines.push(mine ? `Tu rival pierde ${some(face, "vida", "vidas")}.` : `Pierdes ${some(face, "vida", "vidas")}.`);
  const first = before.fights.find((f) => f.blockers.length);
  return { title: first ? (mine ? "Tu rival bloquea" : "Has bloqueado") : mine ? "Tu ataque entra" : "Te han dado", lines, cards: cards.slice(0, 4) };
}

export interface Say { text: string; tip?: string }
/** La frase del centro. «tip» añade el porqué, para quien está aprendiendo. */
export function say(m: Match, s: { selected: number; force: number; aiming: Effect[] | null; playable: boolean; usable: boolean; attackers: boolean; blockers: boolean; picked: boolean; pairs: [number, number][]; /** Tiene algo con lo que contestar. */ answer: boolean }): Say {
  if (m.step === "over") return { text: m.winner === null ? "Empate" : m.winner === 0 ? "Has ganado" : "Ha ganado tu rival" };
  if (s.aiming) { const e = s.aiming.find((x) => "target" in x && x.target); return { text: e && "target" in e && e.target ? `Elige ${targetText(e.target)}.` : "Elige un objetivo.", tip: m.step === "target" ? `${name(m, m.queue[0].id)}: ${effectText(e!)}.` : "Solo brillan los que valen. Toca fuera para dejarlo." }; }
  const top = m.stack.at(-1);
  if (m.waiting === 1) return { text: top?.side === 0 ? "Tu rival puede contestar." : m.active === 1 ? "Juega tu rival." : m.step === "block" ? "Tu rival decide si bloquea." : "Tu rival piensa." };
  switch (m.step) {
    case "respond": return { text: top?.side === 0 ? "¿Añades algo más?" : `Tu rival ${top?.kind === "spell" ? "juega" : "usa"} ${top ? name(m, top.id) : "algo"}.${top?.aim ? ` Va a por ${aimName(m, top.aim)}.` : ""}`, tip: s.answer ? "Todavía no ha pasado. Puedes contestar con lo que brilla o dejarlo pasar." : undefined };
    case "final": return { text: "Tu rival acaba su turno.", tip: "Última ocasión de usar tu maná: se recupera al empezar tu turno." };
    case "draw": return { text: "Roba una carta.", tip: "Toca tu biblioteca. Cada turno empieza robando." };
    case "block": {
      if (s.picked) return { text: "Elige a quién bloquea." };
      const f = forecast(m, s.pairs), lose = f ? -f.life[0] : 0;
      return { text: s.blockers ? (s.pairs.length ? `Con ese bloqueo ${lose > 0 ? `pierdes ${lose}` : "no pierdes vidas"}.` : `Te atacan. Sin bloquear ${lose > 0 ? `pierdes ${lose}` : "no pierdes vidas"}.`) : "Te atacan y no puedes bloquear.", tip: s.blockers ? "Arrastra una criatura tuya hasta la que ataca, o toca una y luego la otra. La calavera marca las que morirían." : undefined };
    }
    case "tricks": return { text: "Última ocasión antes del daño.", tip: "La calavera marca las que morirían ahora mismo. Puedes cambiarlo con un instantáneo o seguir." };
    case "discard": return { text: `Descarta ${some(m.players[0].hand.length - HAND, "carta", "cartas")}.`, tip: "Al acabar el turno no puedes tener más de siete." };
    case "resolve": return { text: `Resuelve ${m.defs[m.pending!.id]?.name}.` };
    default: {
      const me = m.players[0], land = !me.landPlayed && me.hand.some((c) => def(m, c).kind === "land");
      if (s.selected) return { text: `Atacas con ${s.selected}: hasta ${s.force} de daño.`, tip: "Las que atacan se giran y no podrán bloquear en el turno de tu rival." };
      if (land) return { text: "Juega una tierra.", tip: "Arrástrala a la mesa. Las tierras dan maná para pagar lo demás; puedes jugar una por turno." };
      if (s.playable) return { text: m.fought ? "Puedes jugar otra carta." : "Juega tus cartas.", tip: "Las que brillan las puedes pagar. Al señalar una se iluminan las tierras que se van a girar; toca una tierra para elegirla tú." };
      if (s.attackers) return { text: "Puedes atacar.", tip: "Arrastra hacia delante las criaturas que atacan, o tócalas. Las que acaban de llegar esperan un turno." };
      if (s.usable) return { text: "Puedes usar una habilidad.", tip: "Toca el rayo de la carta." };
      return { text: "No te queda nada que hacer." };
    }
  }
}
/** Si una jugada puede cambiar algo ahora: para no parar la partida por nada. */
export function matters(m: Match, effects: Effect[]): boolean {
  const e = effects[0];
  if (!e) return true;
  if ((e.kind === "pump" || e.kind === "counters") && !(e.kind === "pump" && e.power + e.toughness < 0)) {
    // Reforzar solo sirve a una criatura propia que pelea o a la que apuntan.
    const mine = m.table.filter((p) => p.side === 0 && (m.fights.some((f) => f.attacker === p.id || f.blockers.includes(p.id)) || m.stack.some((i) => i.side === 1 && i.aim && "creature" in i.aim && i.aim.creature === p.id))).map((p) => p.id);
    return mine.length > 0 && (!("target" in e && e.target) || aims(m, 0, effects).some((a) => "creature" in a && mine.includes(a.creature)));
  }
  return !(e.kind === "attach" || e.kind === "untap");
}
