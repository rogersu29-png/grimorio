import { cn } from "../lib/cn";
import type { Move } from "../lib/value";
import { Percent } from "./Change";
import { useOwn } from "./Own";

const C = 120, R = 104, WAVE = 8, START = -Math.PI / 2, TURN = Math.PI * 2 * 0.955;

/** El trazo es el precio día a día, enrollado: empieza arriba y gira hasta hoy. Se aleja del centro cuando sube y se acerca cuando baja. */
function trace(values: number[]) {
  const lo = Math.min(...values), hi = Math.max(...values), mid = (lo + hi) / 2, half = Math.max((hi - lo) / 2, mid * 0.004);
  const pts = values.map((v, i) => {
    const a = START + (TURN * i) / (values.length - 1), r = R + ((v - mid) / half) * WAVE;
    return [C + Math.cos(a) * r, C + Math.sin(a) * r];
  });
  const f = (n: number) => n.toFixed(1);
  const curves = pts.slice(1).map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[i], d = pts[Math.min(pts.length - 1, i + 2)];
    return `M${f(b[0])} ${f(b[1])}C${f(b[0] + (p[0] - a[0]) / 6)} ${f(b[1] + (p[1] - a[1]) / 6)} ${f(p[0] - (d[0] - b[0]) / 6)} ${f(p[1] - (d[1] - b[1]) / 6)} ${f(p[0])} ${f(p[1])}`;
  });
  return { curves, end: pts[pts.length - 1] };
}

export function ValueRing({ index, total, move, note, big }: { index: number[]; total: number; move: Move | null; note: string; big?: boolean }) {
  const own = useOwn();
  // Hasta 60 tramos: en periodos largos basta con una muestra.
  const step = Math.max(1, Math.ceil(index.length / 60));
  const shown = index.length > 3 ? index.filter((_, i) => (index.length - 1 - i) % step === 0) : [];
  const t = shown.length > 1 ? trace(shown) : null;
  return (
    <div className={cn("ring-value relative shrink-0", big ? "size-60" : "size-46")}>
      <svg viewBox="0 0 240 240" className="absolute inset-0 size-full" aria-hidden="true">
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--border)" />
        {t?.curves.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--primary)" strokeWidth={big ? 2 : 2.5} strokeLinecap="round" opacity={0.18 + 0.82 * ((i + 1) / t.curves.length) ** 1.4} />)}
        {t && <><circle cx={t.end[0]} cy={t.end[1]} r="11" fill="var(--primary)" opacity=".14" /><circle cx={t.end[0]} cy={t.end[1]} r="5" fill="var(--primary)" stroke="var(--background)" strokeWidth="2" /></>}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <strong className={cn("font-semibold tracking-tight [font-variant-numeric:proportional-nums]", total >= 1e5 ? "text-xl leading-7" : big ? "text-[2rem] leading-10" : "text-2xl leading-8")}>{own.eur(total)}</strong>
        {move && <Percent value={move.pct} className={big ? "text-base leading-6" : "text-sm leading-5"} />}
        {move && <span className="text-xs leading-5 text-muted-foreground">{own.money(move.diff)}</span>}
        <span className="max-w-32 text-xs leading-4 text-muted-foreground">{note}</span>
      </div>
    </div>
  );
}
