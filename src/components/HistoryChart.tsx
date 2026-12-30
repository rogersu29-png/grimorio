import { useEffect, useId, useRef, useState } from "react";
import { eur, shortDate } from "../lib/cards";
import { daysBetween, moveOf, type Point } from "../lib/value";
import { Percent } from "./Change";
import { useOwn } from "./Own";

function nice(span: number) {
  const p = 10 ** Math.floor(Math.log10(span)), n = span / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
const brief = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

const T = 12, B = 24, L = 6, R = 56;

/** Evolución con lectura encima: al pasar el ratón, tocar o usar las flechas se elige un día. «before» es el periodo anterior, alineado por días. */
export function HistoryChart({ points, before, height = 200, title, idle, own }: { points: Point[]; before?: Point[] | null; height?: number; title: string; idle?: string; /** Es el valor de lo que tiene el usuario: se tapa con el ojo. */ own?: boolean }) {
  const id = useId(), box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0), [pick, setPick] = useState<number | null>(null);
  const mine = useOwn(), hide = own && mine.hidden;
  const n = points.length, first = points[0]?.day, last = points[n - 1]?.day;
  useEffect(() => setPick(null), [first, last]);
  useEffect(() => {
    if (!box.current) return;
    const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    o.observe(box.current);
    return () => o.disconnect();
  }, [n > 1]);
  if (n < 2) return <p className="text-sm text-muted-foreground">La gráfica aparecerá cuando haya al menos dos días guardados.</p>;

  const all = [...points, ...(before ?? [])].map((p) => p.value), lo = Math.min(...all), hi = Math.max(...all);
  const step = nice(Math.max(hi - lo, hi * 0.02, 0.02) / 2.2), min = Math.max(0, Math.floor(lo / step + 1e-9) * step), max = Math.max(Math.ceil(hi / step - 1e-9) * step, min + step);
  const span = Math.max(1, daysBetween(first, last));
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (height - T - B);
  const xOf = (from: string, days: number) => (day: string) => L + (daysBetween(from, day) / days) * (W - L - R);
  const x = xOf(first, span);
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(v);

  /** Una curva por tramo seguido. Donde faltan más de tres días queda una línea de puntos: ahí no hay datos. */
  const draw = (s: Point[], fx: (d: string) => number) => {
    const runs: string[] = [], gaps: string[] = [];
    let run = "";
    s.forEach((p, i) => {
      const px = fx(p.day), py = y(p.value), a = s[i - 1];
      if (a && daysBetween(a.day, p.day) <= (a.weekly ? 10 : 3)) {
        const ax = fx(a.day), m = ((ax + px) / 2).toFixed(1);
        run += `C${m} ${y(a.value).toFixed(1)} ${m} ${py.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
      } else {
        if (a) { runs.push(run); gaps.push(`M${fx(a.day).toFixed(1)} ${y(a.value).toFixed(1)}L${px.toFixed(1)} ${py.toFixed(1)}`); }
        run = `M${px.toFixed(1)} ${py.toFixed(1)}`;
      }
    });
    return { line: [...runs, run].join(""), gaps: gaps.join("") };
  };
  const main = draw(points, x), old = before && before.length > 1 ? draw(before, xOf(before[0].day, span)) : null;
  const top = points.map((p, i) => {
    const px = x(p.day).toFixed(1), py = y(p.value).toFixed(1), a = points[i - 1];
    if (!a) return `${px} ${py}`;
    const m = ((x(a.day) + x(p.day)) / 2).toFixed(1);
    return `C${m} ${y(a.value).toFixed(1)} ${m} ${py} ${px} ${py}`;
  }).join("");
  const area = `M${top}L${x(last)} ${height - B}L${L} ${height - B}Z`;
  const at = Math.min(pick ?? n - 1, n - 1), sel = points[at], move = moveOf(points.slice(0, at + 1));
  const near = (clientX: number) => {
    const px = clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.day) - px) < Math.abs(x(points[best].day) - px)) best = i; });
    setPick(best);
  };
  return (
    <div className="history-chart flex min-w-0 flex-col gap-2">
      {idle && pick === null ? <p className="text-sm leading-6 text-muted-foreground">{idle}</p> : (
        <p className="readout flex flex-wrap items-baseline gap-x-2 text-sm" aria-live="polite">
          <strong className="text-base leading-6 font-semibold">{own ? mine.eur(sel.value) : eur(sel.value)}</strong>{move && <Percent value={move.pct} />}<span className="text-muted-foreground">{shortDate(sel.day)}</span>
        </p>
      )}
      <div ref={box} className="w-full" style={{ height }}>
        {W > 0 && (
          <svg width={W} height={height} tabIndex={0} role="img" className="touch-pan-y rounded-md select-none"
            aria-label={`${title}, del ${shortDate(first)} al ${shortDate(last)}${hide ? "" : `: de ${eur(points[0].value)} a ${eur(points[n - 1].value)}`}. Usa las flechas para ver cada día.`}
            onPointerDown={(e) => near(e.clientX)} onPointerMove={(e) => near(e.clientX)} onPointerLeave={(e) => e.pointerType === "mouse" && setPick(null)} onBlur={() => setPick(null)}
            onKeyDown={(e) => { const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (d) { e.preventDefault(); setPick(Math.max(0, Math.min(n - 1, at + d))); } }}>
            <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="var(--primary)" stopOpacity=".14" /><stop offset="1" stopColor="var(--primary)" stopOpacity="0" /></linearGradient></defs>
            {ticks.map((v) => (
              <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" />{!hide && <text x={W} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{step < 1 ? eur(v) : `${Math.round(v)} €`}</text>}</g>
            ))}
            {old && <><path d={old.line} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" opacity=".6" /><path d={old.gaps} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="1 5" strokeLinecap="round" opacity=".6" /></>}
            <path d={area} fill={`url(#${id})`} />
            <path d={main.gaps} fill="none" stroke="var(--primary)" strokeWidth="1.5" strokeDasharray="1 5" strokeLinecap="round" opacity=".7" />
            <path d={main.line} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" />
            {pick !== null && <line x1={x(sel.day)} x2={x(sel.day)} y1={T} y2={height - B} stroke="var(--muted-foreground)" opacity=".6" />}
            <circle cx={x(sel.day)} cy={y(sel.value)} r="5" fill="var(--primary)" stroke="var(--background)" strokeWidth="2" />
            <text x={L} y={height - 4} className="fill-muted-foreground text-[11px]">{brief(first)}</text>
            <text x={W - R} y={height - 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{brief(last)}</text>
          </svg>
        )}
      </div>
      {old && <p className="flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><i className="h-0.5 w-4 bg-primary" />Este periodo</span><span className="flex items-center gap-2"><i className="h-0.5 w-4 bg-muted-foreground/60" />El anterior</span></p>}
    </div>
  );
}
