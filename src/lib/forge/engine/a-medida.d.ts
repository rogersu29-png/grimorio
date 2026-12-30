import type { Mazo, Mesa, Pedido } from "./forja.js";
import type { Combo, Recetas } from "./combos.js";
import type { Nivel, Normas } from "./nivel.js";
/** Un mazo nuevo, sin combos que nadie ha pedido y, si se pide, a un nivel de mesa (1 a 10). «par»: el combo que se ha metido para llegar a un nivel alto. */
export function aMedida(m: Mesa, p: Pedido & { sinCombos?: boolean }, rec: Recetas, normas: Normas, nivel?: number | null): { mazo: Mazo; combos: Combo[]; nivel: Nivel; par: number[] | null };
