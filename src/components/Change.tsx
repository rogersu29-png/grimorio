import { eur, shortDate, type Variation } from "../lib/cards";
import { cn } from "../lib/cn";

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

/** Subida o bajada frente al precio anterior. */
export function Change({ v, className }: { v: Variation | null; className?: string }) {
  return v && <Percent value={Math.abs(v.now - v.prev) > 0.0049 ? v.now / v.prev - 1 : 0} className={cn("text-xs", className)} title={`${eur(v.prev)} el ${shortDate(v.since)}`} />;
}
