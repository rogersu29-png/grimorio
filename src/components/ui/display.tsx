import { rarityColor } from "../../lib/cards";
import { cn } from "../../lib/cn";
import { RARITY_LABEL_MAP } from "../../lib/mtg";
import type { CardSize } from "../../lib/uiPrefs";

export const Skeleton = ({ className }: { className?: string }) => <div className={cn("animate-pulse rounded-md bg-muted", className)} />;

export const RowsSkeleton = ({ rows = 6 }: { rows?: number }) => (
  <div className="flex flex-col gap-4" role="status" aria-label="Cargando">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex items-center gap-4"><Skeleton className="size-14" /><div className="flex flex-1 flex-col gap-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-2 w-full" /></div></div>
    ))}
  </div>
);

/** Cartas por fila según el tamaño elegido en Apariencia. «Grandes» es el de siempre. */
export const CARD_GRID: Record<CardSize, string> = {
  s: "grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-6 md:grid-cols-5 lg:grid-cols-7 xl:grid-cols-9 2xl:grid-cols-12 sm:gap-x-3 sm:gap-y-4",
  m: "grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-9 sm:gap-x-4 sm:gap-y-6",
  l: "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-7"
};
export const CardsSkeleton = ({ size = "l" }: { size?: CardSize }) => (
  <div className={CARD_GRID[size]} role="status" aria-label="Cargando cartas">
    {Array.from({ length: 10 }, (_, i) => <div key={i}><Skeleton className="aspect-[63/88] rounded-xl" /><Skeleton className="mt-4 mb-2 h-4 w-16" /></div>)}
  </div>
);

export function Progress({ pct, label, className }: { pct: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} className={cn("block h-1 w-full overflow-hidden rounded-full bg-muted", className)}>
      <span className="block h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: v > 0 ? `max(4px, ${v}%)` : 0 }} />
    </span>
  );
}

export function Empty({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <span className="mb-2 text-muted-foreground" aria-hidden="true">{icon}</span>
      <h2>{title}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export const Notice = ({ children, good }: { children: React.ReactNode; good?: boolean }) => (
  <div role={good ? "status" : "alert"} className={cn("flex flex-wrap items-center justify-between gap-4 rounded-md border bg-card p-4 text-sm", good ? "border-primary/50" : "border-destructive/50")}>{children}</div>
);

export const Rarity = ({ rarity }: { rarity: string }) => (
  <span className="inline-flex items-center gap-2"><i className="size-2 shrink-0 rounded-full" style={{ background: rarityColor(rarity) }} />{RARITY_LABEL_MAP[rarity] ?? rarity}</span>
);
