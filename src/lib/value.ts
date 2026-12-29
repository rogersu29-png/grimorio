/** Cuentas del histórico. Un punto por día; «flow» es lo que cambió por añadir o quitar cartas, no por los precios. */
export interface Point { day: string; value: number; flow: number; weekly?: boolean }
export interface Move { pct: number; diff: number; flow: number }
export type Period = "7" | "30" | "90" | "365" | "all";

export const PERIODS: { id: Period; label: string; long: string; days: number }[] = [
  { id: "7", label: "7 d", long: "7 días", days: 7 },
  { id: "30", label: "30 d", long: "30 días", days: 30 },
  { id: "90", label: "90 d", long: "90 días", days: 90 },
  { id: "365", label: "1 año", long: "1 año", days: 365 },
  { id: "all", label: "Todo", long: "todo el histórico", days: Infinity }
];
export const periodOf = (id: Period) => PERIODS.find((p) => p.id === id)!;

const DAY = 864e5;
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
export const madridToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());

/** Cuántos días puede alejarse un dato de la fecha pedida y seguir valiendo para ella. Para «un día», ninguno. */
const slack = (days: number) => (days <= 1 ? 0 : days <= 7 ? 3 : 7);

/** Los puntos entre dos fechas, empezando por el último anterior o igual a «from». «full» dice si el histórico llega hasta ahí. */
export function between(points: Point[], from: string, to: string, gap = 7): { points: Point[]; full: boolean } {
  const upTo = points.filter((p) => p.day <= to);
  let start = 0;
  while (start + 1 < upTo.length && upTo[start + 1].day <= from) start++;
  const first = upTo[start];
  // Con un hueco mayor, ese punto ya no representa la fecha pedida.
  const full = !!first && first.day <= from && daysBetween(first.day, from) <= gap;
  return { points: full || !first || first.day > from ? upTo.slice(start) : upTo.slice(start + 1), full };
}

export function inPeriod(points: Point[], period: Period) {
  const last = points[points.length - 1];
  const days = periodOf(period).days;
  if (!last || days === Infinity) return { points, full: true };
  return between(points, addDays(last.day, -days), last.day, slack(days));
}

/** El periodo inmediatamente anterior, solo si hay datos de todo él. */
export function periodBefore(points: Point[], period: Period): Point[] | null {
  const last = points[points.length - 1], days = periodOf(period).days;
  if (!last || days === Infinity) return null;
  const end = addDays(last.day, -days), r = between(points, addDays(end, -days), end, slack(days));
  return r.full && r.points.length > 1 ? r.points : null;
}

/** Encadena los cambios de un día al siguiente sin contar lo añadido o quitado. */
export function moveOf(points: Point[]): Move | null {
  if (points.length < 2) return null;
  let k = 1, diff = 0, flow = 0;
  for (let i = 1; i < points.length; i++) {
    const before = points[i - 1].value, change = points[i].value - points[i].flow - before;
    if (before > 0) k *= 1 + change / before;
    diff += change;
    flow += points[i].flow;
  }
  return { pct: k - 1, diff, flow };
}

/** Lo que han cambiado los precios de la colección en los últimos «days» días. Sin datos de todo el periodo, nada. */
export function moveSince(points: Point[], days: number): Move | null {
  const last = points[points.length - 1];
  if (!last) return null;
  const r = between(points, addDays(last.day, -days), last.day, slack(days));
  return r.full ? moveOf(r.points) : null;
}

/** Solo los precios, en base 100: es lo que dibuja el círculo. */
export function priceIndex(points: Point[]): number[] {
  let k = 100;
  return points.map((p, i) => {
    if (i && points[i - 1].value > 0) k *= (p.value - p.flow) / points[i - 1].value;
    return k;
  });
}

/** Cambio desde hace «days» días hasta el último precio. Sin un precio de esa fecha o muy cercano, no hay dato. */
export function changeSince(points: Point[], days: number): Move | null {
  const last = points[points.length - 1];
  if (!last) return null;
  const target = addDays(last.day, -days), ref = points.filter((p) => p.day <= target).pop();
  return ref && daysBetween(ref.day, target) <= slack(days) && ref.value > 0 ? { pct: last.value / ref.value - 1, diff: last.value - ref.value, flow: 0 } : null;
}
