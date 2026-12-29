// Lee una carta y dice qué sabe hacer con ella la partida. Si no entiende una sola frase, lo dice: nunca la da por resuelta.

export type Keyword = "flying" | "reach" | "first strike" | "double strike" | "trample" | "deathtouch" | "lifelink" | "vigilance" | "haste" | "menace" | "defender" | "indestructible" | "hexproof" | "flash";
export const KEYWORDS: readonly Keyword[] = ["flying", "reach", "first strike", "double strike", "trample", "deathtouch", "lifelink", "vigilance", "haste", "menace", "defender", "indestructible", "hexproof", "flash"];

/** A qué se puede apuntar. */
export interface Target {
  /** Vale un jugador; «foe» si solo el rival. */ player?: true | "foe";
  /** Tipos de permanente que valen. Vacío es cualquiera; sin él, ninguno. */ types?: string[];
  mine?: boolean; foe?: boolean; nonland?: boolean; flying?: boolean; tapped?: boolean; /** Ataca o bloquea. */ fighting?: boolean; attacking?: boolean;
  /** Un hechizo que se está jugando. */ spell?: "any" | "creature" | "noncreature";
}
/** Sin «target», la carta ya dice a quién afecta («to»). Sin ninguno de los dos, a lo mismo que eligió la orden anterior. */
export type Effect =
  | { kind: "damage"; amount: number; target?: Target; to?: "foe" | "you" }
  | { kind: "pump"; power: number; toughness: number; keywords: Keyword[]; target?: Target; to?: "self" | "mine" | "all" }
  | { kind: "counters"; amount: number; target?: Target; to?: "self" | "mine" }
  | { kind: "destroy" | "exile" | "bounce" | "tap" | "untap" | "counter" | "attach"; target: Target }
  | { kind: "draw" | "gain" | "lose" | "drain"; amount: number }
  | { kind: "token"; amount: number; name: string; power: number; toughness: number; keywords: Keyword[]; color: string };
export interface Ability { cost: Cost; tap: boolean; sacrifice: boolean; life: number; /** Solo en tu fase principal. */ slow: boolean; effects: Effect[]; text: string }
export type When = "enters" | "dies" | "attacks" | "hits" | "upkeep";
export interface Trigger { when: When; effects: Effect[]; text: string }
/** Lo que da a otras: a todas las tuyas, o a la que lo lleva puesto. */
export interface Boost { power: number; toughness: number; keywords: Keyword[]; /** No se la da a sí misma. */ other?: boolean }

/** auto: la app la juega entera. partial: ataca, bloquea o da maná, pero algún efecto lo hace la persona. manual: la resuelve la persona. */
export type Support = "auto" | "partial" | "manual";
export type Kind = "land" | "creature" | "instant" | "sorcery" | "other";
export interface Cost { generic: number; /** Un hueco por símbolo de color, con los colores que valen para pagarlo. */ pips: string[][]; x: number; /** Lleva algún símbolo que la app no sabe cobrar. */ odd: boolean }
export interface CardDef {
  key: string; name: string; kind: Kind; types: string[]; cost: Cost; text: string;
  power: number; toughness: number; /** Fuerza o resistencia que no es un número: la pone la persona. */ variable: boolean;
  keywords: Keyword[]; /** Colores que da al girarla. */ mana: string[]; /** Cuánto maná da de una vez. */ amount: number;
  tappedIn: boolean; cantBlock: boolean; unblockable: boolean; sure: boolean; /** Contadores +1/+1 con los que llega. */ counters: number;
  effects: Effect[]; abilities: Ability[]; triggers: Trigger[]; anthem: Boost | null; /** Lo que da a la criatura que lo lleva. */ worn: Boost | null; aura: boolean;
  support: Support;
  /** Al jugarla hay algo que hacer a mano en ese momento. Si no, la ayuda se pide cuando toque. */ asks: boolean;
}
/** Lo que se guarda de cada carta. */
export interface CardData { key: string; name: string; mana_cost: string | null; type_line: string | null; oracle_text: string | null; power?: string | null; toughness?: string | null }

const COLORS = ["W", "U", "B", "R", "G"], BASIC: Record<string, string> = { Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G" };
const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 }, NUM = "(a|an|one|two|three|four|five|six|seven|eight|\\d+)";
const count = (s: string) => NUMBERS[s.toLowerCase()] ?? Number(s);
const COLOR_WORDS: Record<string, string> = { white: "W", blue: "U", black: "B", red: "R", green: "G", colorless: "C" };

export function readCost(cost: string | null): Cost {
  const out: Cost = { generic: 0, pips: [], x: 0, odd: false };
  for (const [, s] of (cost ?? "").matchAll(/\{([^}]+)\}/g)) {
    if (/^\d+$/.test(s)) out.generic += Number(s);
    else if (s === "X") out.x++;
    else {
      // Phyrexiano y «dos o un color» se pueden pagar de otra forma. Se cobran por el color, que siempre es legal.
      const colors = s.split("/").filter((c) => COLORS.includes(c) || c === "C");
      if (colors.length) out.pips.push(colors); else out.odd = true;
    }
  }
  return out;
}
export const manaValue = (c: Cost) => c.generic + c.pips.length;

const keyList = (s: string): Keyword[] | null => { const l = s.toLowerCase().split(/, and |, | and |; /).map((x) => x.trim()); return l.every((w) => (KEYWORDS as readonly string[]).includes(w)) ? (l as Keyword[]) : null; };

const TOKENS: Record<string, string> = { Sapling: "Retoño", Saproling: "Saprolín", Soldier: "Soldado", Goblin: "Trasgo", Zombie: "Zombie", Spirit: "Espíritu", Beast: "Bestia", Wolf: "Lobo", Bird: "Ave", Cat: "Felino", Elf: "Elfo", "Elf Warrior": "Guerrero elfo", "Human Soldier": "Soldado humano", Human: "Humano", Knight: "Caballero", Dragon: "Dragón", Rat: "Rata", Insect: "Insecto", Snake: "Serpiente", Elemental: "Elemental", Thopter: "Tóptero", Servo: "Servo", Bear: "Oso", Angel: "Ángel", Demon: "Demonio", Vampire: "Vampiro", Bat: "Murciélago", Squirrel: "Ardilla", Rabbit: "Conejo", Dog: "Perro", Spider: "Araña", Elephant: "Elefante", Treefolk: "Pueblo-arbóreo", Golem: "Gólem", Construct: "Constructo", Pirate: "Pirata", Merfolk: "Tritón", Warrior: "Guerrero" };
const PERMANENTS: Record<string, string[]> = { creature: ["Creature"], artifact: ["Artifact"], enchantment: ["Enchantment"], land: ["Land"], planeswalker: ["Planeswalker"], permanent: [] };
function readTarget(s: string): Target | null {
  if (s === "any target") return { player: true, types: ["Creature", "Planeswalker"] };
  let m = /^target (player|opponent)( or planeswalker)?$/.exec(s);
  if (m) return { player: m[1] === "opponent" ? "foe" : true, ...(m[2] && { types: ["Planeswalker"] }) };
  m = /^target (creature |noncreature )?spell$/.exec(s);
  if (m) return { spell: m[1] ? (m[1].trim() as "creature" | "noncreature") : "any" };
  m = /^target (tapped |attacking or blocking |attacking |nonland )?([a-z]+(?: or [a-z]+)?)( you control| an opponent controls| you don't control)?( with flying)?$/.exec(s);
  if (!m) return null;
  const kinds = m[2].split(" or ");
  if (!kinds.every((k) => PERMANENTS[k])) return null;
  return { types: kinds.flatMap((k) => PERMANENTS[k]), ...(m[1] === "tapped " && { tapped: true }), ...(m[1] === "attacking or blocking " && { fighting: true }), ...(m[1] === "attacking " && { attacking: true }), ...(m[1] === "nonland " && { nonland: true }), ...(m[3] === " you control" && { mine: true }), ...(m[3] && m[3] !== " you control" && { foe: true }), ...(m[4] && { flying: true }) };
}
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Una sola orden, sin el punto final. «after»: antes ya se ha elegido un objetivo, y «it» se refiere a él. */
function readClause(raw: string, after: boolean): Effect[] | null {
  const s = low(raw.trim()).replace(/^you (draw|create|put|lose|gain|return|destroy|exile|tap|untap)\b/, (_, v: string) => (v === "lose" || v === "gain" ? `you ${v}` : v));
  const it = after ? {} : { to: "self" as const };
  if (after && /^it (deals|can't be regenerated)/.test(s)) return s === "it can't be regenerated" ? [] : null;
  let m = /^(?:~|it|this creature) deals (\d+) damage to (.+)$/.exec(s);
  if (m) {
    if (m[2] === "each opponent") return [{ kind: "damage", amount: Number(m[1]), to: "foe" }];
    if (m[2] === "you") return [{ kind: "damage", amount: Number(m[1]), to: "you" }];
    const t = readTarget(m[2]);
    return t && !t.spell ? [{ kind: "damage", amount: Number(m[1]), target: t }] : null;
  }
  m = /^(.+?) gets? ([+-]\d+)\/([+-]\d+)(?: and gains? (.+?))? until end of turn$/.exec(s) ?? null;
  const g = m ? null : /^(.+?) gains? (.+?) until end of turn$/.exec(s);
  if (m || g) {
    const keys = m ? (m[4] ? keyList(m[4]) : []) : keyList(g![2]), who = (m ?? g!)[1], base = { kind: "pump" as const, power: m ? Number(m[2]) : 0, toughness: m ? Number(m[3]) : 0, keywords: keys ?? [] };
    if (!keys) return null;
    if (who === "~") return [{ ...base, to: "self" }];
    if (who === "it") return [{ ...base, ...it }];
    if (who === "creatures you control") return [{ ...base, to: "mine" }];
    if (who === "all creatures") return [{ ...base, to: "all" }];
    const t = readTarget(who);
    return t?.types?.join() === "Creature" ? [{ ...base, target: t }] : null;
  }
  m = /^(destroy|exile|tap|untap) (target .+)$/.exec(s);
  if (m) { const t = readTarget(m[2]); return t && !t.spell && !t.player ? [{ kind: m[1] as "destroy", target: t }] : null; }
  m = /^return (target .+) to (?:its|their) owner's hand$/.exec(s);
  if (m) { const t = readTarget(m[1]); return t && !t.spell && !t.player ? [{ kind: "bounce", target: t }] : null; }
  m = /^counter (target .+)$/.exec(s);
  if (m) { const t = readTarget(m[1]); return t?.spell ? [{ kind: "counter", target: t }] : null; }
  m = new RegExp(`^draw ${NUM} cards?$`).exec(s);
  if (m) return [{ kind: "draw", amount: count(m[1]) }];
  m = /^you (gain|lose) (\d+) life$/.exec(s);
  if (m) return [{ kind: m[1] as "gain", amount: Number(m[2]) }];
  m = /^each opponent loses (\d+) life$/.exec(s);
  if (m) return [{ kind: "drain", amount: Number(m[1]) }];
  m = new RegExp(`^put ${NUM} \\+1/\\+1 counters? on (.+)$`).exec(s);
  if (m) {
    const amount = count(m[1]);
    if (m[2] === "~") return [{ kind: "counters", amount, to: "self" }];
    if (m[2] === "it") return [{ kind: "counters", amount, ...it }];
    if (m[2] === "each creature you control") return [{ kind: "counters", amount, to: "mine" }];
    const t = readTarget(m[2]);
    return t?.types?.join() === "Creature" ? [{ kind: "counters", amount, target: t }] : null;
  }
  m = new RegExp(`^create ${NUM} (\\d+)/(\\d+) ([a-z ]+?) ((?:[A-Z][A-Za-z'-]+ )+)(?:artifact )?creature tokens?(?: with (.+))?$`).exec(s);
  if (m) {
    const words = m[4].split(/ and | /), keys = m[6] ? keyList(m[6]) : [];
    if (!keys || !words.every((w) => COLOR_WORDS[w])) return null;
    return [{ kind: "token", amount: count(m[1]), power: Number(m[2]), toughness: Number(m[3]), name: TOKENS[m[5].trim()] ?? m[5].trim(), keywords: keys, color: COLOR_WORDS[words[0]] }];
  }
  return null;
}
/** Un efecto entero: una o varias órdenes seguidas. Si falla una, falla todo. */
export function readEffects(text: string): Effect[] | null {
  const out: Effect[] = [];
  for (const sentence of text.replace(/\.$/, "").split(/\. /)) {
    const after = (l: Effect[]) => l.some((e) => "target" in e && e.target);
    let got = readClause(sentence, after(out));
    if (!got) {
      const parts = sentence.split(/, then | and (?=you |draw |each |create |put |~ |target )/);
      if (parts.length === 2) { const a = readClause(parts[0], after(out)), b = a && readClause(parts[1], after([...out, ...a])); got = a && b && [...a, ...b]; }
    }
    if (!got) return null;
    out.push(...got);
  }
  // De momento, un solo objetivo por carta: con dos habría que elegirlos por separado.
  return out.filter((e) => "target" in e && e.target).length > 1 ? null : out;
}

/** Colores de «{T}: Add …». null si la frase pide algo más o no se entiende. */
function manaOf(line: string): { colors: string[]; amount: number } | null {
  const m = /^\{T\}: Add (.+?)\.$/.exec(line);
  if (!m) return null;
  if (/^one mana of any color$/.test(m[1])) return { colors: [...COLORS], amount: 1 };
  if (/^(\{[WUBRGC]\})\1*$/.test(m[1])) return { colors: [m[1][1]], amount: m[1].length / 3 };
  if (/^\{[WUBRGC]\}((, | or |, or )\{[WUBRGC]\})+$/.test(m[1])) return { colors: [...m[1].matchAll(/\{(.)\}/g)].map((x) => x[1]), amount: 1 };
  return null;
}
function readAbility(line: string): Ability | null {
  const m = /^([^:"]+): (.+)$/.exec(line);
  if (!m) return null;
  let mana = "", tap = false, sacrifice = false, life = 0;
  for (const part of m[1].split(", ")) {
    if (/^(\{[^}]+\})+$/.test(part)) { for (const [sym] of part.matchAll(/\{[^}]+\}/g)) { if (sym === "{T}") tap = true; else if (sym === "{Q}" || sym === "{E}") return null; else mana += sym; } }
    else if (/^sacrifice ~$/i.test(part)) sacrifice = true;
    else if (/^pay \d+ life$/i.test(part)) life = Number(/\d+/.exec(part)![0]);
    else return null;
  }
  const cost = readCost(mana), slow = / Activate only as a sorcery\.$/.test(m[2]), effects = readEffects(m[2].replace(/ Activate only as a sorcery\.$/, ""));
  return effects && !cost.x && !cost.odd ? { cost, tap, sacrifice, life, slow, effects, text: line } : null;
}
const WHEN: [RegExp, When][] = [[/^When ~ enters, (.+)$/, "enters"], [/^When ~ dies, (.+)$/, "dies"], [/^Whenever ~ attacks, (.+)$/, "attacks"], [/^Whenever ~ deals combat damage to a player, (.+)$/, "hits"], [/^At the beginning of your upkeep, (.+)$/, "upkeep"]];
function readTrigger(line: string): Trigger | null {
  for (const [re, when] of WHEN) {
    const m = re.exec(line);
    // «Puedes robar» o «puedes ganar vida» se hace siempre: nunca perjudica, salvo sin cartas en la biblioteca.
    const effects = m && readEffects(m[1].replace(/^you may (draw a card|gain)/, "$1"));
    if (effects) return { when, effects, text: line };
  }
  return null;
}

export function readCard(d: CardData): CardDef {
  const type = d.type_line ?? "", front = type.split(" // ")[0], types = front.split(" — ")[0], subtypes = front.split(" — ")[1] ?? "", twoFaces = type.includes(" // ") || d.name.includes(" // ");
  const kind: Kind = /\bLand\b/.test(types) ? "land" : /\bCreature\b/.test(types) ? "creature" : /\bInstant\b/.test(types) ? "instant" : /\bSorcery\b/.test(types) ? "sorcery" : "other";
  const spell = kind === "instant" || kind === "sorcery", cost = readCost(d.mana_cost), aura = /\bAura\b/.test(subtypes), p = Number(d.power), t = Number(d.toughness);
  const out: CardDef = {
    key: d.key, name: d.name, kind, types: ["Creature", "Artifact", "Enchantment", "Land", "Planeswalker"].filter((x) => types.includes(x)), cost, text: d.oracle_text ?? "", power: 0, toughness: 0,
    variable: kind === "creature" && !(d.power && d.toughness && Number.isInteger(p) && Number.isInteger(t)), keywords: [], mana: [], amount: 1,
    tappedIn: false, cantBlock: false, unblockable: false, sure: false, counters: 0, effects: [], abilities: [], triggers: [], anthem: null, worn: null, aura, support: "auto", asks: false,
  };
  if (!out.variable) { out.power = p || 0; out.toughness = t || 0; }
  let unknown = twoFaces || cost.odd || cost.x > 0, asks = unknown;
  const keywords = new Set<Keyword>(), mana = new Set<string>(), stop = (line: string) => { unknown = true; if (/\benters\b|\bas (this|you|~)\b|when you cast|choose/i.test(line)) asks = true; };
  if (kind === "land") for (const s of subtypes.split(" ")) if (BASIC[s]) mana.add(BASIC[s]);
  const short = d.name.includes(",") ? d.name.split(",")[0] : null, clean = (l: string) => { let x = l.replaceAll(d.name, "~"); if (short) x = x.replaceAll(short, "~"); return x.replace(/\bThis (creature|artifact|enchantment|land|permanent|Aura|Equipment|token|Vehicle)\b/g, "~").replace(/\bthis (creature|artifact|enchantment|land|permanent|Aura|Equipment|token)\b/g, "~"); };
  for (const raw of twoFaces ? [] : (d.oracle_text ?? "").replace(/\s*\([^)]*\)/g, "").split("\n")) {
    const line = clean(raw.trim());
    if (!line) continue;
    const keys = keyList(line);
    if (keys) { for (const k of keys) keywords.add(k); continue; }
    if (/^~ enters( the battlefield)? tapped\.$/.test(line)) { out.tappedIn = true; continue; }
    if (/^~ can't block\.$/.test(line)) { out.cantBlock = true; continue; }
    if (/^~ can't be blocked\.$/.test(line)) { out.unblockable = true; continue; }
    if (/^This spell can't be countered\.$/.test(line)) { out.sure = true; continue; }
    if (spell) { const e = readEffects(line); if (e && ![...out.effects, ...e].some((x, i, l) => "target" in x && x.target && l.findIndex((y) => "target" in y && y.target) !== i)) out.effects.push(...e); else stop(line); continue; }
    let m = new RegExp(`^~ enters with ${NUM} \\+1/\\+1 counters? on it\\.$`).exec(line);
    if (m) { out.counters = count(m[1]); continue; }
    m = /^(Other c|C)reatures you control (?:get ([+-]\d+)\/([+-]\d+))?(?: and )?(?:have (.+))?\.$/.exec(line);
    if (m && (m[2] || m[4]) && !out.anthem) { const k = m[4] ? keyList(m[4]) : []; if (k) { out.anthem = { power: Number(m[2] ?? 0), toughness: Number(m[3] ?? 0), keywords: k, other: m[1] !== "C" }; continue; } }
    if (aura && /^Enchant creature$/.test(line)) { out.effects.push({ kind: "attach", target: { types: ["Creature"] } }); continue; }
    m = /^(?:Enchanted|Equipped) creature (?:gets ([+-]\d+)\/([+-]\d+))?(?: and )?(?:has (.+))?\.$/.exec(line);
    if (m && (m[1] || m[3]) && !out.worn) { const k = m[3] ? keyList(m[3]) : []; if (k) { out.worn = { power: Number(m[1] ?? 0), toughness: Number(m[2] ?? 0), keywords: k }; continue; } }
    m = /^Equip ((?:\{[^}]+\})+)$/.exec(line);
    if (m && !readCost(m[1]).x) { out.abilities.push({ cost: readCost(m[1]), tap: false, sacrifice: false, life: 0, slow: true, effects: [{ kind: "attach", target: { types: ["Creature"], mine: true } }], text: line }); continue; }
    const made = manaOf(line);
    // Con dos habilidades de maná distintas solo se juntan si dan lo mismo de una vez.
    if (made && (mana.size === 0 || made.amount === out.amount)) { for (const c of made.colors) mana.add(c); out.amount = made.amount; continue; }
    const trigger = readTrigger(line);
    if (trigger) { out.triggers.push(trigger); continue; }
    const ability = readAbility(line);
    if (ability) { out.abilities.push(ability); continue; }
    stop(line);
  }
  if (out.variable) unknown = asks = true;
  if (spell && !out.effects.length) unknown = true;
  if (kind === "other" && !mana.size && !out.abilities.length && !out.triggers.length && !out.anthem && !out.worn) unknown = true;
  // Un aura que no se sabe a qué va, o un caminante de planos, los lleva la persona.
  const body = !spell && !/\b(Planeswalker|Battle|Saga)\b/.test(front) && !twoFaces && (!aura || out.effects.some((e) => e.kind === "attach"));
  if (kind === "other" && !body) unknown = true;
  // Un hechizo que no se entiende siempre para la partida.
  if (unknown && (spell || !body)) { asks = true; out.effects = []; }
  out.keywords = [...keywords]; out.mana = [...mana]; out.support = !unknown ? "auto" : body ? "partial" : "manual"; out.asks = unknown && asks;
  return out;
}
export const TOKEN: CardDef = { ...readCard({ key: "ficha", name: "Ficha", mana_cost: null, type_line: "Creature", oracle_text: null, power: "1", toughness: "1" }) };
