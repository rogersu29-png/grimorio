import type { Mesa } from "./forja.js";
/** Las normas de mesa oficiales: qué cartas cuentan. Van con los datos, porque nombran las cartas por su puesto en la lista. */
export interface Normas { desde: string; oficial: Record<string, number[]>; sinTierras: number[]; gratis: number[]; turnos: number[]; piden: Record<string, [string, number]> }
export interface Nivel {
  /** Del 1 al 10, por cómo juega. */ nivel: number; fuerza: number;
  /** Nivel oficial, del 1 al 5: el que toca por cómo juega o el que obligan las normas, el más alto. */ oficial: number; /** El que obligan las normas. */ minimo: number;
  normas: { texto: string; cartas: number[]; minimo: number }[]; /** De 0 a 10: 3 es un mazo de tienda y 9,5 uno de torneo. */ partes: { clave: string; nota: number; dato: number }[]; /** Las que más lo suben. */ suben: { carta: number; puntos: number }[]; oficiales: { carta: number; grupo: string }[];
}
export const NOMBRES: string[];
export const OFICIALES: string[];
