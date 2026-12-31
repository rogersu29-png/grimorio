import { cn } from "../lib/cn";

export interface Metric { label: string; value: React.ReactNode; note: React.ReactNode; href?: string }

/** Cabecera compacta con las tres cifras que importan en cada pantalla. */
export function Metrics({ items }: { items: Metric[] }) {
  return (
    <div className="metrics glass grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl">
      {items.map((m) => {
        const Tag = m.href ? "a" : "div";
        return (
          <Tag key={m.label} href={m.href} className={cn("flex min-w-0 flex-col gap-1 px-2 py-4 min-[360px]:px-3 -outline-offset-2 sm:px-6", m.href && "transition-colors hover:bg-foreground/5 active:bg-foreground/10")}>
            <span className="text-xs text-muted-foreground">{m.label}</span>
            <strong className="truncate text-base leading-7 font-semibold min-[380px]:text-lg min-[380px]:leading-7 sm:text-2xl sm:leading-8">{m.value}</strong>
            <span className="line-clamp-2 text-xs text-muted-foreground">{m.note}</span>
          </Tag>
        );
      })}
    </div>
  );
}
