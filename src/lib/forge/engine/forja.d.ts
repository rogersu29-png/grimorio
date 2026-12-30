/** Una carta por dentro. Las cartas se nombran por su puesto en la lista (i). Precios en céntimos; -1, sin precio. */
export interface Pieza { i: number; nombre: string; es: string; coste: string; mv: number; ident: number; precio: number; tierra: boolean; lider: boolean; basica: boolean; fama: number; da: Map<number, number>; busca: Map<number, number> }
export interface Mesa { cartas: Pieza[] }
export interface Eje { clave: string; nombre: string; fuerza: number }
export interface Pedido {
  comandante: number; estilo?: string; temas?: string[]; presupuesto?: number | null; precioMax?: number | null;
  /** Copias que se tienen de cada carta. */ coleccion?: Map<number, number>; soloMias?: boolean; si?: number[]; no?: number[]; evitar?: string[]; semilla?: number;
}
export interface Puesta { carta: number; copias: number; mia: boolean; uso: string; motivos: string[]; valor: number }
export interface Mazo {
  comandante: number; ejes: Eje[]; /** De cada eje, cuántas lo dan y cuántas lo aprovechan. */ tienen: [number, number][]; cartas: Puesta[]; tierras: number;
  usos: Record<string, number>; /** [mínimo, tope útil] */ metas: Record<string, [number, number]>; curva: number[]; medio: number; total: number; falta: number; sinPrecio: number;
  compra: { carta: number; precio: number; suma: number; mientras: number | null }[]; avisos: string[];
}
export interface Arranque { manos: number; /** Primera mano jugable, comandante a tiempo y partidas sin tierras: de 0 a 1. */ buena: number; puntual: number; atascada: number }
export function abrir(datos: Record<string, unknown>): Mesa;
export function crear(m: Mesa, p: Pedido): Mazo;
export function comandantes(m: Mesa, b: { colores?: number | null; temas?: string[]; estilo?: string; precioMax?: number | null; coleccion?: Map<number, number>; soloMias?: boolean; no?: number[] }, cuantos?: number): { carta: number; ejes: Eje[]; motivos: string[] }[];
export function buscarEjes(m: Mesa, comandante: number, pedidos?: string[], cuantos?: number, mazo?: number[]): Eje[];
export function entender(m: Mesa, texto: string): { temas: string[]; evitar: string[]; si: number[]; no: number[]; frases: string[]; dudas: string[]; estilo?: string; colores?: number; presupuesto?: number; precioMax?: number; sinCombos?: boolean; /** Nivel de mesa, del 1 al 10. */ nivel?: number };
export function arranque(m: Mesa, z: { cartas: { carta: number; copias: number; uso: string }[]; comandante: number }, manos?: number, semilla?: number): Arranque;
export function letras(ident: number): string;
