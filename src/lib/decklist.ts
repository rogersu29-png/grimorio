import type { Board } from "./decks";

/** Una línea de una lista pegada: «4 Belladonna Took (HOB) 4». */
export interface ListLine { text: string; quantity: number; name: string; set?: string; num?: string; board: Board }
export interface ParsedList { lines: ListLine[]; name: string; /** La lista dice qué edición es alguna carta. */ editions: boolean; commander: boolean }

const HEADERS: [RegExp, Board | "skip"][] = [
  [/^(commanders?|comandantes?)$/, "commander"],
  [/^(deck|main ?(deck|board)?|mazo|principal)$/, "main"],
  [/^(side ?board|side|banquillo|reserva|companion|compañero)$/, "side"],
  [/^(maybe ?board|considering|tokens?|fichas|about|acerca de)$/, "skip"]
];
/** Títulos por tipo que ponen algunas apps entre las cartas: «Creatures (23)». */
const TYPES = /^(creatures?|criaturas?|lands?|tierras?|instants?|instantáneos?|sorcer(y|ies)|conjuros?|artifacts?|artefactos?|enchantments?|encantamientos?|planeswalkers?|battles?|batallas?|spells?|hechizos?|others?|otr[ao]s)$/;

export function parseList(text: string): ParsedList {
  const lines: ListLine[] = [];
  let board: Board | "skip" = "main", name = "", titled = false, blockStart = 0;
  const blocks: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let l = raw.trim().replace(/\s+/g, " ");
    if (!l) { if (lines.length > blockStart) { blocks.push(lines.length); blockStart = lines.length; } continue; }
    if (/^(\/\/|#)/.test(l)) l = l.replace(/^(\/\/|#)\s*/, "").replace(/^(?!.*\b(side|main|deck|commander)).*$/i, "");
    const title = l.replace(/\s*[([]?\d*[)\]]?\s*:?$/, "").toLowerCase();
    const head = HEADERS.find(([r]) => r.test(title));
    if (head) { board = head[1]; titled ||= board !== "skip"; continue; }
    if (!l || TYPES.test(title)) continue;
    const named = l.match(/^(?:name|nombre):? (.+)$/i);
    if (named && lines.length === 0) { name = named[1]; if (board === "skip") board = "main"; continue; }
    if (board === "skip") continue;
    let where: Board = board;
    if (/^SB:\s*/i.test(l)) { where = "side"; titled = true; l = l.replace(/^SB:\s*/i, ""); }
    if (/\*CMDR\*/i.test(l)) where = "commander";
    const m = l.replace(/\s*(\*[^*]*\*|\^[^^]*\^|#\S.*)\s*/g, " ").trim().match(/^(?:(\d{1,3})\s*x?\s+)?(.+?)(?:\s+[([]([A-Za-z0-9]{2,6})[)\]](?:\s+([A-Za-z0-9★†-]+))?)?(?:\s+\[[^\]]*\])?$/);
    if (!m || Number(m[1] ?? 1) === 0) continue;
    lines.push({ text: raw.trim(), quantity: Math.max(1, Number(m[1] ?? 1)), name: m[2].trim(), set: m[3], num: m[4], board: where });
  }
  // Sin títulos, muchas apps separan el banquillo con una línea en blanco.
  if (!titled && blocks[0] !== undefined && blocks[0] < lines.length) {
    const count = (a: ListLine[]) => a.reduce((n, x) => n + x.quantity, 0), last = blocks.filter((b) => b < lines.length).pop()!;
    const top = count(lines.slice(0, last)), end = count(lines.slice(last));
    if (top >= 40 && end <= 15) for (const x of lines.slice(last)) x.board = "side";
  }
  return { lines, name: name.slice(0, 80), editions: lines.some((x) => x.set), commander: lines.some((x) => x.board === "commander") };
}
