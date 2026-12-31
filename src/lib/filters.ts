// Búsqueda, filtros y orden de cada apartado. Duran mientras se está en él, también al abrir una ficha y volver. Al irse a otro, todo vuelve a estar como al principio.
const all: (() => void)[] = [];
/** Un juego de filtros con sus valores de partida. Se cambia escribiendo en él. */
export function filters<T extends object>(start: T): T {
  const now = { ...start };
  all.push(() => Object.assign(now, start));
  return now;
}
export const clearFilters = () => { for (const reset of all) reset(); };
