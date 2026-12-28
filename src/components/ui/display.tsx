import { cn } from "../../lib/cn";
import { parseManaSymbols, RARITY_LABEL_MAP } from "../../lib/mtg";

export const Skeleton = ({ className }: { className?: string }) => <div className={cn("animate-pulse rounded-md bg-muted", className)} />;

export const RowsSkeleton = ({ rows = 6 }: { rows?: number }) => (
  <div className="flex flex-col gap-4" role="status" aria-label="Cargando">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex items-center gap-4"><Skeleton className="size-14" /><div className="flex flex-1 flex-col gap-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-2 w-full" /></div></div>
    ))}
  </div>
);

export const CARD_GRID = "grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
export const CardsSkeleton = () => (
  <div className={CARD_GRID} role="status" aria-label="Cargando cartas">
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

const RARITY_COLOR: Record<string, string> = { mythic: "var(--mythic)", rare: "var(--rare)", uncommon: "var(--uncommon)" };
export const Rarity = ({ rarity }: { rarity: string }) => (
  <span className="inline-flex items-center gap-2"><i className="size-2 shrink-0 rounded-full" style={{ background: RARITY_COLOR[rarity] ?? "var(--common)" }} />{RARITY_LABEL_MAP[rarity] ?? rarity}</span>
);

const PIP: Record<string, string> = { W: "#f3ead0", U: "#a9d3ea", B: "#c3b9c9", R: "#f0a88c", G: "#a5cfa3" };
export function ManaPips({ cost }: { cost: string | null }) {
  const symbols = parseManaSymbols(cost);
  if (symbols.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1" role="img" aria-label={`Coste de maná: ${cost}`}>
      {symbols.map((s, i) => <span key={i} className="grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-semibold text-zinc-900" style={{ background: PIP[s] ?? "#d4d4d8" }}>{s}</span>)}
    </span>
  );
}
