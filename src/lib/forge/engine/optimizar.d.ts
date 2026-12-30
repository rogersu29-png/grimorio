import type { Arranque, Eje, Mesa, Pedido, Puesta } from "./forja.js";
import type { Combo, Recetas } from "./combos.js";
import type { Nivel, Normas } from "./nivel.js";
export interface Foto { cartas: number; tierras: number; usos: Record<string, number>; curva: number[]; medio: number; total: number; arranque: Arranque }
export interface Cambio { clase: string; sale: number | null; entra: number | null; precio: number; mia: boolean; porqueSale: string; porqueEntra: string }
export interface Mejora { jefes: number[]; ejes: Eje[]; metas: Record<string, [number, number]>; fallos: string[]; cambios: Cambio[]; antes: Foto; despues: Foto; final: Puesta[]; flojas: number[]; listo: boolean; avisos: string[]; gasto: number; combos: Combo[]; casi: Combo[]; nivelAntes: Nivel | null; nivel: Nivel | null }
export function optimizar(m: Mesa, e: Omit<Pedido, "comandante"> & { jefes: number[]; cartas: Map<number, number>; /** Cartas del mazo que la base no conoce. */ aparte?: number; cambios?: number; proteger?: number[]; meter?: number[]; combos?: Recetas; sinCombos?: boolean; normas?: Normas; /** Nivel de mesa al que llevarlo, del 1 al 10. */ nivel?: number | null }): Mejora;
