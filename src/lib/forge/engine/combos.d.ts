import type { Mesa } from "./forja.js";
export interface Combo { nombre: string; /** Qué se consigue. */ texto: string; gana: boolean; cartas: number[]; otras?: number[][]; como: string; pide?: string; remata?: number[]; dos: boolean; falta?: { carta: number; precio: number; mia: boolean }[] }
export interface Recetas { recetas: unknown[] }
export function buscarCombos(r: Recetas, hay: Set<number>, pesa?: (i: number) => number): Combo[];
export function aUnaCarta(m: Mesa, r: Recetas, hay: Set<number>, puede: (i: number) => boolean, precio: (i: number) => number, mia: (i: number) => boolean, tope?: number): Combo[];
