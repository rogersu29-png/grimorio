import { eur, shortDate, type Variation } from "../lib/cards";
import { cn } from "../lib/cn";

const pct = new Intl.NumberFormat("es-ES", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });

/** Subida o bajada frente al precio anterior. El signo y la flecha lo dicen sin depender del color. */
export function Change({ v, money, className }: { v: Variation | null; money?: boolean; className?: string }) {
  if (!v) return null;
  const diff = v.now - v.prev, up = diff > 0.0049, down = diff < -0.0049;
  return (
    <span className={cn("change whitespace-nowrap text-xs font-medium", up ? "text-(--up)" : down ? "text-(--down)" : "text-muted-foreground", className)} title={`${eur(v.prev)} el ${shortDate(v.since)}`}>
      {(up || down) && <span aria-hidden="true">{up ? "▲" : "▼"} </span>}{up || down ? pct.format(v.now / v.prev - 1) : "0 %"}{money && (up || down) && ` (${up ? "+" : "−"}${eur(Math.abs(diff))})`}
    </span>
  );
}
