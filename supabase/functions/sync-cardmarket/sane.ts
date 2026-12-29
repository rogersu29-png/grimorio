/**
 * La tendencia de Cardmarket a veces se queda en 0,02 € en cartas que nadie vende por menos de 10.
 * Si es más de cinco veces menor que la oferta más barata y que la media de 30 días, vale la menor de esas dos. Todo en céntimos; 0 es «sin dato».
 */
export const sane = (trend: number, low: number, avg: number): number =>
  trend && low && avg && trend * 5 < low && trend * 5 < avg ? Math.min(low, avg) : trend;
