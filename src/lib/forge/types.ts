// Lo que se piden y se contestan la pantalla y el hilo que crea los mazos. Los precios van en céntimos; -1, sin precio.
import type { Arranque } from "./engine/forja.js";

export interface Theme { key: string; name: string }
/** Una carta tal como la nombra el creador: «n» es su nombre en inglés, el que la busca en Grimorio. */
export interface Piece { i: number; n: string; es: string; cost: string; mv: number; colors: string; price: number; basic: boolean; land: boolean }
export interface Placed extends Piece { copies: number; mine: boolean; use: string; why: string[]; worth: number }
export interface ComboView { text: string; wins: boolean; cards: Piece[]; also: Piece[][]; how: string; needs: string | null; finish: Piece[]; two: boolean; missing: (Piece & { mine: boolean })[] }
export interface Shape { lands: number; uses: Record<string, number>; curve: number[]; average: number; start: Arranque }
/** Nivel de mesa. «level», del 1 al 10, por cómo juega; «official», del 1 al 5, el que toca o el que obligan las normas. */
export interface Level { level: number; official: number; rules: { text: string; cards: Piece[]; /** Las que no caben en la lista. */ more: number; /** Nivel oficial más bajo que lo admite. */ floor: number }[]; /** De 0 a 10. */ parts: { key: string; score: number }[]; /** Las que más lo suben. */ lifts: Piece[] }
interface Common { chiefs: Piece[]; themes: Theme[]; goals: Record<string, [number, number]>; cards: Placed[]; warnings: string[]; combos: ComboView[]; near: ComboView[]; shape: Shape; level: Level }
/** Un mazo nuevo. */
export interface Made extends Common { kind: "made"; /** Lo que falta por comprar. */ missing: number; total: number; /** Otros temas que admite el comandante. */ more: Theme[]; shopping: (Piece & { sum: number; meanwhile: Piece | null })[] }
export interface Swap { out: Piece | null; in: Piece | null; whyOut: string; whyIn: string; price: number; mine: boolean; /** Corrige algo que no cumple las reglas. */ fix: boolean }
/** Los cambios propuestos en un mazo que ya existe. */
export interface Improved extends Common { kind: "improved"; faults: string[]; swaps: Swap[]; before: Shape; levelBefore: Level; spent: number; weak: Piece[]; /** No sigue porque los siguientes casi no se notan. */ done: boolean }

/** Lo que se pide. «no» son cartas que no quiere; «keep», las que se quedan; «add», las que tienen que entrar. */
export interface Wish { style: string; themes: string[]; budget: number | null; cardMax: number | null; avoid: string[]; noCombos: boolean; onlyMine: boolean; /** Nivel de mesa, del 1 al 10. null: el que salga. */ level: number | null; no: number[]; keep: number[]; add: number[]; seed: number }
/** Copias que se tienen, por nombre en inglés. */
export type Owned = [name: string, n: number][];
export interface Understood { phrases: string[]; doubts: string[]; themes: string[]; avoid: string[]; keep: number[]; no: number[]; style: string | null; colors: string | null; budget: number | null; cardMax: number | null; noCombos: boolean; level: number | null }
export interface Ready { themes: Theme[]; leads: { i: number; n: string; es: string; colors: string }[]; precons: { id: number; name: string; year: string; lead: string }[]; /** Si los precios son los de hoy. */ fresh: boolean }
export interface Lead extends Piece { why: string[]; themes: Theme[]; mine: boolean }
export type Source = { precon: number } | { chiefs: string[]; cards: Owned };

export interface Api {
  open: { with: { cards: ArrayBuffer; support: ArrayBuffer; keys: ArrayBuffer; prices: ArrayBuffer | null }; gives: Ready };
  make: { with: { lead: number; wish: Wish; owned: Owned }; gives: Made };
  improve: { with: { from: Source; wish: Wish; owned: Owned; changes: number }; gives: Improved | { kind: "no-lead" } };
  leads: { with: { colors: string | null; wish: Wish; owned: Owned }; gives: Lead[] };
  understand: { with: string; gives: Understood };
  texts: { with: ArrayBuffer; gives: string[] };
}
export type Ask = { [K in keyof Api]: { id: number; do: K; with: Api[K]["with"] } }[keyof Api];
export type Reply = { id: number; ok: unknown } | { id: number; bad: string };
