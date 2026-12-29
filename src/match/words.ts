// Lo que la partida dice con palabras: el texto de cada carta, el historial, la frase guía y la explicación del combate.
import { def, find, type Aim, type Event, type Match, type Side } from "../lib/match/engine.ts";
import type { CardDef, Keyword } from "../lib/match/cards.ts";

const KEY: Record<Keyword, [name: string, help: string]> = {
  flying: ["Vuela", "Solo la bloquean las que vuelan o tienen alcance."], reach: ["Alcance", "Puede bloquear a las que vuelan."],
  "first strike": ["Daña primero", "Hace su daño antes que las demás."], "double strike": ["Daña dos veces", "Hace daño antes y también a la vez que las demás."],
  trample: ["Arrolla", "El daño que sobra al bloquearla pasa al jugador."], deathtouch: ["Toque mortal", "Mata a cualquier criatura a la que haga daño."],
  lifelink: ["Vínculo vital", "Ganas tanta vida como daño hace."], vigilance: ["Vigilancia", "No se gira al atacar."], haste: ["Prisa", "Puede atacar nada más llegar."],
  menace: ["Amenaza", "Hacen falta dos o más para bloquearla."], defender: ["Defensor", "No puede atacar."], indestructible: ["Indestructible", "El daño no la mata."], hexproof: ["Antimaleficio", "El otro jugador no puede elegirla como objetivo."],
};
const MANA: Record<string, string> = { W: "blanco", U: "azul", B: "negro", R: "rojo", G: "verde", C: "incoloro" };
export const KINDS = { land: "Tierra", creature: "Criatura", instant: "Instantáneo", sorcery: "Conjuro", other: "Permanente" } as const;
export const shortKeys = (d: CardDef) => d.keywords.map((k) => KEY[k][0]).join(", ");

export function cardText(d: CardDef): string[] {
  const out = d.keywords.map((k) => `${KEY[k][0]}. ${KEY[k][1]}`);
  if (d.mana.length) out.push(`Al girarla da un maná ${d.mana.map((c) => MANA[c]).join(" o ")}.`);
  for (const e of d.effects) {
    if (e.kind === "damage") out.push(`Hace ${e.amount} de daño a ${{ any: "una criatura o a un jugador", creature: "una criatura", player: "un jugador" }[e.target]}.`);
    if (e.kind === "pump") out.push(`Una criatura recibe ${sign(e.power)}/${sign(e.toughness)} hasta el final del turno.`);
    if (e.kind === "destroy") out.push("Destruye una criatura.");
    if (e.kind === "draw") out.push(e.amount === 1 ? "Robas una carta." : `Robas ${e.amount} cartas.`);
    if (e.kind === "gain") out.push(`Ganas ${e.amount} vidas.`);
  }
  if (d.kind === "instant") out.push("Vale también en medio del combate.");
  return out.length ? out : ["Sin habilidades."];
}
const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const list = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l.at(-1)}`);
const name = (m: Match, id: number) => m.defs[id]?.name ?? "una carta";
const aimName = (m: Match, a: Aim) => ("player" in a ? (a.player === 0 ? "ti" : "tu rival") : name(m, a.creature));

/** Una línea del historial, o null si no aporta nada. */
export function tell(m: Match, e: Event): string | null {
  const you = "side" in e && e.side === 0;
  switch (e.t) {
    case "turn": return you ? `Turno ${e.turn}: te toca` : `Turno ${e.turn}: le toca a tu rival`;
    case "draw": return `${you ? "Robas" : "Tu rival roba"} ${some(e.amount, "carta", "cartas")}.`;
    case "play": return `${you ? "Juegas" : "Tu rival juega"} ${name(m, e.id)}${e.target ? ` contra ${aimName(m, e.target)}` : ""}.`;
    case "attack": return `${you ? "Atacas" : "Tu rival ataca"} con ${list(e.ids.map((id) => name(m, id)))}.`;
    case "block": return e.pairs.length ? e.pairs.map(([b, a]) => `${name(m, b)} bloquea a ${name(m, a)}.`).join(" ") : you ? "No bloqueas." : "Tu rival no bloquea.";
    case "hit": return "player" in e.to ? null : `${name(m, e.from)} hace ${e.amount} de daño a ${name(m, e.to.creature)}.`;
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
/** La frase del centro. «guide» añade el porqué, para quien está aprendiendo. */
export function say(m: Match, s: { selected: number; aiming: boolean; playable: boolean; attackers: boolean; blockers: boolean; picked: boolean }): Say {
  if (m.step === "over") return { text: m.winner === null ? "Empate" : m.winner === 0 ? "Has ganado" : "Ha ganado tu rival" };
  if (s.aiming) return { text: "Elige un objetivo.", tip: "Solo brillan los que valen. Toca fuera para dejarlo." };
  if (m.waiting === 1) return { text: m.active === 1 ? "Juega tu rival." : m.step === "block" ? "Tu rival decide si bloquea." : "Tu rival piensa." };
  switch (m.step) {
    case "draw": return { text: "Roba una carta.", tip: "Toca tu biblioteca. Cada turno empieza robando." };
    case "block": return s.picked ? { text: "Elige a quién bloquea." } : { text: s.blockers ? "Te atacan. ¿Bloqueas?" : "Te atacan y no puedes bloquear.", tip: s.blockers ? "Toca una criatura tuya y luego a la que ataca. Si no bloqueas, el daño te lo llevas tú." : undefined };
    case "tricks": return { text: "Última ocasión antes del daño.", tip: "Puedes jugar un instantáneo ahora o seguir." };
    case "discard": return { text: `Descarta ${some(m.players[0].hand.length - 7, "carta", "cartas")}.`, tip: "Al acabar el turno no puedes tener más de siete." };
    case "resolve": return { text: `Resuelve ${m.defs[m.pending!.id]?.name}.` };
    default: {
      const me = m.players[0], land = !me.landPlayed && me.hand.some((c) => def(m, c).kind === "land");
      if (s.selected) return { text: `Atacas con ${s.selected}.`, tip: "Las que atacan se giran y no podrán bloquear en el turno de tu rival." };
      if (land) return { text: "Juega una tierra.", tip: "Arrástrala a la mesa. Las tierras dan maná para pagar lo demás; puedes jugar una por turno." };
      if (s.playable) return { text: m.fought ? "Puedes jugar otra carta." : "Juega tus cartas.", tip: "Las que brillan las puedes pagar. El número de la esquina es lo que cuestan." };
      if (s.attackers) return { text: "Puedes atacar.", tip: "Toca las criaturas que atacan. Las que acaban de llegar esperan un turno." };
      return { text: "No te queda nada que hacer." };
    }
  }
}
export const aimedAt = (m: Match, a: Aim) => ("creature" in a ? find(m, a.creature) : undefined);
