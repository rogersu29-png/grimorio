// Decide qué carta es a partir de la ilustración y de lo que se lee abajo. Si las dos cosas no apuntan a una sola versión, no elige: pregunta.
import type { Quad } from "./geometry";

export interface Line { text: string; sure: number }
/** Una ilustración parecida: cuánto se parece, si la imagen que encaja es la edición en español y todas las versiones que la llevan, primero las que más se parecen. */
export interface ArtHit { sim: number; es: boolean; ids: string[]; /** Nombre de la ilustración. */ art?: string; /** Principio del identificador de la carta en las reglas: la misma carta puede tener varias ilustraciones. */ oracle?: string }
export type ScanResult = { found: false } | { found: true; quad: Quad; arts: ArtHit[]; lines: Line[]; crop: Blob };

/** Lo que hace falta saber de una versión para decidir. */
export interface Print { id: string; set_code: string; collector_number: string; finishes: string[] }

/** Cuándo se da por buena la ilustración: se parece mucho, o bastante y a mucha distancia de la siguiente. Medido con 2.100 fotos simuladas. */
export const SURE = 0.55, FAIR = 0.45, GAP = 0.12;
/** Por debajo, ni siquiera se propone. */
export const MAYBE = 0.45;

const SWAP: Record<string, string> = { O: "0", Q: "0", D: "0", I: "1", L: "1", "|": "1", S: "5", B: "8", Z: "2", G: "6" };
/** Letras y números que el lector confunde, igualados. */
export const plain = (s: string) => s.toUpperCase().replace(/[OQDIL|SBZG]/g, (c) => SWAP[c]);
const LANGS: Record<string, string> = { EN: "en", SP: "es", ES: "es", FR: "fr", DE: "de", IT: "it", PT: "pt", JP: "ja", JA: "ja", KR: "ko", RU: "ru", CS: "zhs", CT: "zht" };

export interface Printed {
  /** Edición, tal como se lee. */ code: string | null; number: string | null; language: string | null; /** true: estrella de foil; false: punto. */ foil: boolean | null;
  /** Todo lo que se ha creído leer, si se ha mirado en varios sitios. Se compara con las versiones posibles: el ruido no coincide con ninguna. */
  codes?: string[]; numbers?: string[];
}
export const NOTHING: Printed = { code: null, number: null, language: null, foil: null };
/** Desde M15 las cartas llevan impresos abajo a la izquierda la edición y el número. */
export const PRINTED_SINCE = "2014-07-01";

/** Las dos primeras líneas son las del sitio donde deberían estar. Las demás, de buscar más arriba y más abajo: en cualquiera puede salir una cosa o la otra. */
export function readPrinted(lines: Line[]): Printed {
  const first = readTwo(lines[0]?.text, lines[1]?.text);
  if (lines.length < 3) return first;
  const all = [first, ...lines.slice(2).map((l) => readTwo(l.text, l.text))], codes = all.flatMap((x) => x.code ?? []), numbers = all.flatMap((x) => x.number ?? []);
  return { ...mergePrinted(all), codes, numbers };
}
/** De varias lecturas de lo impreso, lo que más se repite en cada dato. En los empates, lo último leído, que suele estar mejor enfocado. */
export function mergePrinted(reads: Printed[]): Printed {
  const most = <T extends string | boolean>(all: (T | null)[], same: (v: T) => unknown = (v) => v): T | null => {
    let best: T | null = null, votes = 0;
    for (const v of all) { if (v === null) continue; const n = all.filter((x) => x !== null && same(x) === same(v)).length; if (n >= votes) { best = v; votes = n; } }
    return best;
  };
  const list = (own: "codes" | "numbers", one: "code" | "number") => (reads.some((r) => r[own]) ? { [own]: reads.flatMap((r) => r[own] ?? r[one] ?? []) } : {});
  return { code: most(reads.map((r) => r.code), plain), number: most(reads.map((r) => r.number), Number), language: most(reads.map((r) => r.language)), foil: most(reads.map((r) => r.foil)), ...list("codes", "code"), ...list("numbers", "number") };
}

function readTwo(top = "", bottom = ""): Printed {
  const a = top.toUpperCase().replace(/／/g, "/"), b = bottom.toUpperCase().replace(/\s/g, "");
  const m = /^[^A-Z0-9]*([A-Z0-9]{3,5}?)([·•.:\-*★✶+¥,'´`~]+)(EN|SP|ES|FR|DE|IT|PT|JP|JA|KR|RU|CS|CT)/.exec(b) ?? /^[^A-Z0-9]*([A-Z0-9]{3})()(EN|SP)/.exec(b);
  // «024/249», «R 0137» o «323 U». Si se pierde la barra, «054287» también empieza por el número.
  const n = /([0-9OILSBQD|]{1,4})\/[0-9OILSBQD|]{2,3}/.exec(a) ?? /^[^A-Z0-9]*(?:[CURMSTL]\s*)?([0-9O]{3,6})/.exec(a);
  return {
    code: m?.[1] ?? null, language: m ? LANGS[m[3]] : null, foil: m ? (/[*★✶]/.test(m[2]) ? true : /[·•.]/.test(m[2]) ? false : null) : null,
    // En las antiguas, «© 1993–2005» se lee «019932» y no es ningún número de carta.
    number: n && /\d/.test(n[1]) && !/^(0199\d+|199\d{2,})$/.test(plain(n[1])) ? plain(n[1]) : null
  };
}

/** Las promociones llevan impresa la edición de la que salen: «pdom» pone «DOM», y The List conserva la original. */
export const printedCode = (c: Print) => (c.set_code === "plst" ? c.collector_number.split("-")[0].toLowerCase() : /^[ptfasj].{3,}/.test(c.set_code) ? c.set_code.slice(1) : c.set_code);
const printedNumber = (c: Print) => /(\d+)[a-z★†]*$/i.exec(c.collector_number)?.[1] ?? "";

const isPromo = (c: Print) => /^p.{3}$/.test(c.set_code) && c.set_code !== "plst";
/** Una letra mal leída: «LIR» por «LTR». */
const nearCode = (c: Print, code: string) => [c.set_code, printedCode(c)].some((s) => { const a = plain(s), b = plain(code); return a.length === b.length && [...a].filter((x, i) => x !== b[i]).length === 1; });
const sameCode = (c: Print, code: string) => [c.set_code, printedCode(c)].some((s) => plain(s) === plain(code) || (code.length > 3 && plain(code).slice(1) === plain(s)));
function sameNumber(c: Print, read: string): boolean {
  const n = printedNumber(c);
  if (!n || Number(read) === Number(n)) return !!n;
  // «054/287» sin la barra: lo que sobra tiene que poder ser el total de cartas de la expansión.
  const total = read.slice(3);
  return read.length > 4 && ((read.startsWith(n.padStart(3, "0")) && (total.length < 3 || (Number(total) >= 50 && Number(total) <= 600))) || read.startsWith(n.padStart(4, "0")));
}

/** ¿Es esta la versión que dicen la edición y el número impresos? */
export const matches = (c: Print, { code, number }: Printed) => !!code && !!number && sameCode(c, code) && sameNumber(c, number);

/** De varias versiones con la misma ilustración, las que encajan con lo impreso. Primero, edición y número; si uno falla, el otro, siempre que no señalen a cartas distintas. */
function byPrinted<T extends Print>(all: T[], { code, number, codes = code ? [code] : [], numbers = number ? [number] : [] }: Printed): T[] {
  // La reedición de Unstable («ulst») lleva impresos la edición y el número de la original: no se distinguen.
  if (all.some((c) => c.set_code === "ulst")) return [];
  const num = all.filter((c) => numbers.some((n) => sameNumber(c, n)));
  const exact = all.filter((c) => codes.some((x) => sameCode(c, x))), near = exact.length ? exact : all.filter((c) => codes.some((x) => nearCode(c, x))), both = near.filter((c) => num.includes(c));
  if (both.length) return both;
  if (near.length) return num.length ? [] : near;
  // Una edición que se lee igual dos veces y no es ninguna de estas no es ruido: la versión buena no está aquí.
  return codes.length === 1 || codes.some((x, i) => codes.some((y, j) => i !== j && plain(x) === plain(y))) ? [] : num;
}
/** Las promociones, detrás de la versión normal. */
const usual = <T extends Print>(l: T[]) => [...l.filter((c) => !isPromo(c) && c.set_code !== "plst"), ...l.filter((c) => isPromo(c) || c.set_code === "plst")];

export type Verdict<T extends Print> =
  | { kind: "sure"; card: T; options: T[] }
  | { kind: "doubt"; /** Por qué hay que elegir. */ why: "versions" | "text" | "weak"; options: T[] }
  | { kind: "unknown" };

export interface Reading { arts: ArtHit[]; printed: Printed }

/** Cómo se llama una ilustración. */
export const keyOf = (a: ArtHit | undefined) => a?.art ?? a?.ids[0] ?? "";
/** Lo que más se parece de las otras cartas. Otra ilustración de la misma no le hace sombra. */
export const rival = (arts: ArtHit[]) => arts.find((a, i) => i > 0 && !(a.oracle && a.oracle === arts[0].oracle))?.sim ?? 0;
export const known = (arts: ArtHit[]) => !!arts[0] && (arts[0].sim >= SURE || (arts[0].sim >= FAIR && arts[0].sim - rival(arts) >= GAP));
export const languageOf = ({ arts, printed }: Reading) => printed.language ?? (arts[0]?.es ? "es" : "en");

/**
 * «cards» son las fichas de todas las versiones que puede ser, y «byText», las que tienen la edición y el número leídos.
 * «set» es la expansión fijada por el usuario, si la hay. «spanish» son las expansiones que se imprimieron en español.
 * «old» dice si una versión es anterior a M15: lo que se lea abajo no puede señalarla.
 */
export function decide<T extends Print>({ arts, printed }: Reading, cards: Map<string, T>, byText: T[], { set, spanish, old = () => false }: { set?: string; spanish?: Set<string>; old?: (c: T) => boolean } = {}): Verdict<T> {
  const inSet = (l: T[]) => (set ? l.filter((c) => c.set_code === set) : l), of = (a: ArtHit | undefined) => (a?.ids ?? []).flatMap((i) => cards.get(i) ?? []);
  // Una carta en español no puede ser de una expansión que solo salió en inglés. De las promociones no hay datos fiables: no se descartan.
  const printable = (l: T[]) => { if (!spanish?.size || languageOf({ arts, printed }) !== "es") return l; const f = l.filter((c) => spanish.has(c.set_code) || isPromo(c)); return f.length ? f : l; };
  const fits = (c: T) => matches(c, printed);
  if (known(arts)) {
    const all = printable(inSet(of(arts[0])));
    if (all.length === 1) return { kind: "sure", card: all[0], options: all };
    const text = byPrinted(all.filter((c) => !old(c)), printed);
    if (text.length === 1) return { kind: "sure", card: text[0], options: all };
    if (all.length) return { kind: "doubt", why: "versions", options: [...usual(text), ...usual(all.filter((c) => !text.includes(c)))] };
  }
  // La ilustración sola no basta. Si el texto señala una versión y su ilustración está entre las más parecidas, las dos cosas coinciden.
  const near = inSet(arts.flatMap(of)), both = near.filter(fits);
  if (both.length === 1) return { kind: "sure", card: both[0], options: both };
  const read = inSet(byText).filter((c) => !both.includes(c));
  if (both.length || read.length) return { kind: "doubt", why: "text", options: [...both, ...read] };
  const weak = inSet(arts.filter((a) => a.sim >= MAYBE).flatMap(of));
  return weak.length ? { kind: "doubt", why: "weak", options: weak } : { kind: "unknown" };
}

/** Acabado: si solo existe uno, ese. Si no, lo que diga el símbolo impreso; y si no se ve, el normal. */
export function guessFinish<F extends string>(card: { finishes: F[] }, printed: Printed): F {
  const f = card.finishes;
  if (f.length === 1) return f[0];
  const foil = f.find((x) => x === "foil") ?? f.find((x) => x === "etched"), normal = f.find((x) => x === "nonfoil");
  return (printed.foil ? foil : normal) ?? normal ?? f[0];
}
