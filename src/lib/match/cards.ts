// Lee una carta y dice qué sabe hacer con ella la partida. Si no entiende una sola frase, lo dice: nunca la da por resuelta.

export type Keyword = "flying" | "reach" | "first strike" | "double strike" | "trample" | "deathtouch" | "lifelink" | "vigilance" | "haste" | "menace" | "defender" | "indestructible" | "hexproof";
const KEYWORDS: readonly Keyword[] = ["flying", "reach", "first strike", "double strike", "trample", "deathtouch", "lifelink", "vigilance", "haste", "menace", "defender", "indestructible", "hexproof"];

export type Target = "any" | "creature" | "player";
export type Effect =
  | { kind: "damage"; amount: number; target: Target }
  | { kind: "pump"; power: number; toughness: number; target: "creature" }
  | { kind: "destroy"; target: "creature" }
  | { kind: "draw"; amount: number }
  | { kind: "gain"; amount: number };

/** auto: la app la juega entera. partial: ataca, bloquea o da maná, pero algún efecto lo hace la persona. manual: la resuelve la persona. */
export type Support = "auto" | "partial" | "manual";
export type Kind = "land" | "creature" | "instant" | "sorcery" | "other";

export interface Cost { generic: number; /** Un hueco por símbolo de color, con los colores que valen para pagarlo. */ pips: string[][]; x: number; /** Lleva algún símbolo que la app no sabe cobrar. */ odd: boolean }
export interface CardDef {
  key: string; name: string; kind: Kind; cost: Cost; text: string;
  power: number; toughness: number; /** Fuerza o resistencia que no es un número: la pone la persona. */ variable: boolean;
  keywords: Keyword[]; /** Colores que da al girarla. */ mana: string[]; /** Cuánto maná da de una vez. */ amount: number;
  tappedIn: boolean; effects: Effect[]; support: Support;
  /** Al jugarla hay algo que hacer a mano en ese momento. Si no, la ayuda se pide cuando toque. */ asks: boolean;
}
/** Lo que se guarda de cada carta. */
export interface CardData { key: string; name: string; mana_cost: string | null; type_line: string | null; oracle_text: string | null; power?: string | null; toughness?: string | null }

const COLORS = ["W", "U", "B", "R", "G"], BASIC: Record<string, string> = { Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G" };
const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const count = (s: string) => NUMBERS[s.toLowerCase()] ?? Number(s);

export function readCost(cost: string | null): Cost {
  const out: Cost = { generic: 0, pips: [], x: 0, odd: false };
  for (const [, s] of (cost ?? "").matchAll(/\{([^}]+)\}/g)) {
    if (/^\d+$/.test(s)) out.generic += Number(s);
    else if (s === "X") out.x++;
    else {
      const colors = s.split("/").filter((c) => COLORS.includes(c) || c === "C");
      if (colors.length) out.pips.push(colors); else out.odd = true;
      // Phyrexiano y «dos o un color» se pueden pagar de otra forma. Se cobran por el color, que siempre es legal.
    }
  }
  return out;
}
export const manaValue = (c: Cost) => c.generic + c.pips.length;

/** Colores de «{T}: Add …». null si la frase pide algo más o no se entiende. */
function manaOf(line: string): { colors: string[]; amount: number } | null {
  const m = /^\{T\}: Add (.+?)\.$/.exec(line);
  if (!m) return null;
  if (/^one mana of any color$/.test(m[1])) return { colors: [...COLORS], amount: 1 };
  if (/^(\{[WUBRGC]\})\1*$/.test(m[1])) return { colors: [m[1][1]], amount: m[1].length / 3 };
  if (/^\{[WUBRGC]\}((, | or |, or )\{[WUBRGC]\})+$/.test(m[1])) return { colors: [...m[1].matchAll(/\{(.)\}/g)].map((x) => x[1]), amount: 1 };
  return null;
}
function effectOf(line: string, self: string): Effect | null {
  const l = line.replace(self, "~");
  let m = /^~ deals (\d+) damage to (any target|target creature|target player|target player or planeswalker|target opponent|target opponent or planeswalker)\.$/.exec(l);
  if (m) return { kind: "damage", amount: Number(m[1]), target: m[2] === "any target" ? "any" : m[2] === "target creature" ? "creature" : "player" };
  m = /^Target creature gets ([+-]\d+)\/([+-]\d+) until end of turn\.$/.exec(l);
  if (m) return { kind: "pump", power: Number(m[1]), toughness: Number(m[2]), target: "creature" };
  if (/^Destroy target creature\.$/.test(l)) return { kind: "destroy", target: "creature" };
  m = /^Draw (a|an|one|two|three|four|five|six|seven) cards?\.$/.exec(l);
  if (m) return { kind: "draw", amount: count(m[1]) };
  m = /^You gain (\d+) life\.$/.exec(l);
  if (m) return { kind: "gain", amount: Number(m[1]) };
  return null;
}

export function readCard(d: CardData): CardDef {
  const type = d.type_line ?? "", types = type.split(" — ")[0], subtypes = type.split(" — ")[1] ?? "", twoFaces = type.includes(" // ") || d.name.includes(" // ");
  const kind: Kind = /\bLand\b/.test(types) ? "land" : /\bCreature\b/.test(types) ? "creature" : /\bInstant\b/.test(types) ? "instant" : /\bSorcery\b/.test(types) ? "sorcery" : "other";
  const cost = readCost(d.mana_cost), keywords = new Set<Keyword>(), mana = new Set<string>(), effects: Effect[] = [];
  let amount = 1, tappedIn = false, unknown = twoFaces || cost.odd || cost.x > 0, asks = unknown;
  if (kind === "land") for (const s of subtypes.split(" ")) if (BASIC[s]) mana.add(BASIC[s]);
  const text = (d.oracle_text ?? "").replace(/\([^)]*\)/g, "");
  for (const raw of twoFaces ? [] : text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const words = line.toLowerCase().split(/, |; /);
    if (words.every((w) => (KEYWORDS as readonly string[]).includes(w))) { for (const w of words) keywords.add(w as Keyword); continue; }
    if (/^(This land|This creature|This artifact|.+) enters( the battlefield)? tapped\.$/.test(line) && (line.startsWith("This ") || line.startsWith(d.name))) { tappedIn = true; continue; }
    const made = kind === "instant" || kind === "sorcery" ? null : manaOf(line);
    // Con dos habilidades de maná distintas solo se juntan si dan lo mismo de una vez.
    if (made && (mana.size === 0 || made.amount === amount)) { for (const c of made.colors) mana.add(c); amount = made.amount; continue; }
    const effect = kind === "instant" || kind === "sorcery" ? effectOf(line, d.name) : null;
    // De momento, un solo objetivo por carta: con dos habría que elegirlos por separado.
    if (effect && !(("target" in effect) && effects.some((e) => "target" in e))) { effects.push(effect); continue; }
    unknown = true;
    if (/\benters\b|\bas (this|you)\b|when you cast|choose/i.test(line)) asks = true;
  }
  const p = Number(d.power), t = Number(d.toughness), variable = kind === "creature" && !(d.power && d.toughness && Number.isInteger(p) && Number.isInteger(t));
  if (variable) unknown = asks = true;
  if ((kind === "instant" || kind === "sorcery") && !effects.length) unknown = true;
  if (kind === "other" && !mana.size) unknown = true;
  // Un hechizo que no se entiende siempre para la partida.
  if (unknown && (kind === "instant" || kind === "sorcery")) asks = true;
  const body = kind === "creature" || kind === "land" || kind === "other";
  return {
    key: d.key, name: d.name, kind, cost, text: d.oracle_text ?? "", power: variable ? 0 : p || 0, toughness: variable ? 0 : t || 0, variable,
    keywords: [...keywords], mana: [...mana], amount, tappedIn, effects: unknown && !body ? [] : effects,
    support: !unknown ? "auto" : body && !/\b(Planeswalker|Battle)\b/.test(types) && !twoFaces ? "partial" : "manual", asks,
  };
}
