import { eur, shortDate } from "../lib/cards";

export interface Point { day: string; value: number }

export function LineChart({ points, title }: { points: Point[]; title: string }) {
  if (points.length < 2) return <p className="muted">La gráfica aparecerá cuando haya al menos dos días de precios guardados.</p>;
  const W = 640, H = 190, L = 74, R = 14, T = 14, B = 28;
  const vals = points.map((p) => p.value);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max((hi - lo) * 0.12, hi * 0.01, 0.05);
  const min = Math.max(0, lo - pad), max = hi + pad;
  const t0 = Date.parse(points[0].day), t1 = Date.parse(points[points.length - 1].day);
  const x = (d: string) => L + ((Date.parse(d) - t0) / (t1 - t0)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.day).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  return (
    <svg className="line-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: de ${eur(vals[0])} a ${eur(vals[vals.length - 1])}`}>
      {[min, (min + max) / 2, max].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border-slate)" />
          <text x={L - 8} y={y(v) + 4} textAnchor="end">{eur(v)}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--emerald-bright)" strokeWidth="2.2" strokeLinejoin="round" />
      {points.map((p) => (
        <circle key={p.day} cx={x(p.day)} cy={y(p.value)} r={points.length > 60 ? 1.5 : 3.5} fill="var(--emerald-bright)"><title>{`${shortDate(p.day)}: ${eur(p.value)}`}</title></circle>
      ))}
      <text x={L} y={H - 6}>{shortDate(points[0].day)}</text>
      <text x={W - R} y={H - 6} textAnchor="end">{shortDate(points[points.length - 1].day)}</text>
    </svg>
  );
}
