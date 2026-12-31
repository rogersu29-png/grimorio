import { eur, shortDate, type Variation } from "../lib/cards";
import { cn } from "../lib/cn";
import type { Move } from "../lib/value";
import { useOwn } from "./Own";

const pct = new Intl.NumberFormat("es-ES", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });
export const money = (v: number) => `${v > 0.0049 ? "+" : v < -0.0049 ? "−" : ""}${eur(Math.abs(v))}`;

/** Un porcentaje con su flecha. El signo y la flecha lo dicen sin depender del color. */
export function Percent({ value, className, title }: { value: number; className?: string; title?: string }) {
  const up = value >= 0.0005, down = value <= -0.0005;
  return (
    <span className={cn("change whitespace-nowrap font-medium", up ? "text-(--up)" : down ? "text-(--down)" : "text-muted-foreground", className)} title={title}>
      {(up || down) && <span aria-hidden="true" className="mr-[.35em] text-[.75em]">{up ? "▲" : "▼"}</span>}{up || down ? pct.format(value).replace("-", "−") : "0 %"}
    </span>
  );
}

/** Subida o bajada frente al precio anterior. Con «old», el precio es el último conocido y se dice en vez de dar un cambio. */
export function Change({ v, old, long, own, className }: { v: Variation | null; old?: string | null; long?: boolean; /** El cambio es de lo que tiene el usuario, no de una carta suelta. */ own?: boolean; className?: string }) {
  const { say } = useOwn();
  if (old) return <span className={cn("old-price text-xs whitespace-nowrap text-muted-foreground", className)} title={`Último precio conocido. Cardmarket no da otro desde el ${shortDate(old)}.`}>{long ? "Último conocido" : "Antiguo"}</span>;
  return v && <Percent value={Math.abs(v.now - v.prev) > 0.0049 ? v.now / v.prev - 1 : 0} className={cn("text-xs", className)} title={`${own ? say(v.prev) : eur(v.prev)} el ${shortDate(v.since)}`} />;
}

/** El cambio en varios plazos a la vez. Sin dato de un plazo, se dice. */
export function Moves({ cells, amounts }: { cells: { name: string; move: Move | null }[]; amounts?: boolean }) {
  const own = useOwn();
  return (
    <ul className="moves grid auto-cols-fr grid-flow-col gap-2 text-center">{cells.map(({ name, move }) => (
      <li key={name} className="flex min-w-0 flex-col gap-1 rounded-lg border bg-(image:--surface) px-1 py-3">
        <span className="text-xs text-muted-foreground">{name}</span>
        {move ? <Percent value={move.pct} className="text-sm" /> : <span className="text-xs leading-5 text-muted-foreground">Sin datos</span>}
        {amounts && <span className="text-xs text-muted-foreground">{move ? own.money(move.diff) : "—"}</span>}
      </li>))}</ul>
  );
}
