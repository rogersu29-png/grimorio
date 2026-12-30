import { cn } from "../lib/cn";
import { plural } from "../lib/cards";

/** Cartas por coste de maná. */
export function Curve({ title, values, labels }: { title?: string; values: number[]; labels: string[] }) {
  const max = Math.max(1, ...values);
  return (
    <section className="flex flex-col gap-4">
      {title && <h2>{title}</h2>}
      <ol className="curve flex h-32 items-end gap-2">{values.map((n, i) => (
        <li key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-xs text-muted-foreground" aria-label={`Coste ${labels[i].replace("+", " o más").replace("-", " o ")}: ${plural(n, "carta", "cartas")}`}>
          <span className="font-medium text-foreground">{n || ""}</span><span className={cn("min-h-0.5 w-full rounded-t-sm bg-primary", !n && "opacity-25")} style={{ height: `${(n / max) * 72}%` }} />{labels[i]}
        </li>))}</ol>
    </section>
  );
}
