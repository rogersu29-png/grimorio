import type { MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { cn } from "../lib/cn";
import { coverUrl, num } from "../lib/cards";
import { useOwn } from "./Own";
import { Progress } from "./ui/display";

/** El símbolo de la expansión en oro, como en una carta rara. La imagen solo da la silueta. */
export const SetSymbol = ({ set, size = 24 }: { set: MtgSet | undefined; size?: number }) =>
  set?.icon_svg_uri ? <span className="set-symbol" style={{ width: size, height: size, "--shape": `url("${set.icon_svg_uri}")` } as React.CSSProperties} aria-hidden="true" /> : null;

export function useSetCount(set: MtgSet) {
  const { progress, prefs } = useStore();
  const p = progress.get(set.code);
  const owned = (prefs.baseOnly ? p?.ownedBase : p?.owned) ?? 0;
  const total = prefs.baseOnly ? set.total_base : set.total;
  return { owned, total, pct: total ? (owned / total) * 100 : 0, value: p?.value ?? 0 };
}

export const setHref = (code: string) => `#/expansiones/${encodeURIComponent(code)}`;

/** Una expansión en una fila. Con ilustración y valor en las empezadas; con su símbolo en el listado completo. */
export function SetRow({ set, art }: { set: MtgSet; art?: boolean }) {
  const { owned, total, pct, value } = useSetCount(set);
  const own = useOwn();
  const cover = art ? coverUrl(set) : null;
  const count = total === 0 ? (set.cards_synced_at ? "Sin cartas todavía" : "Descargando cartas…")
    : pct >= 100 ? `Completa, ${num(total)} cartas` : owned > 0 ? `${num(owned)} de ${num(total)}` : `${num(total)} cartas`;
  return (
    <a href={setHref(set.code)} className="flex items-center gap-4 rounded-lg p-2 transition-colors hover:bg-muted/60 active:bg-muted">
      <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-md bg-muted", art ? "h-14 w-20" : "size-11")}>
        {cover ? <img src={cover} alt="" loading="lazy" decoding="async" className="size-full object-cover" title={set.cover_artist ? `Ilustración de ${set.cover_artist}` : undefined} /> : <SetSymbol set={set} size={28} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-4">
          <span className="flex min-w-0 items-center gap-2">{cover && <SetSymbol set={set} size={18} />}<strong className="truncate font-medium">{set.name}</strong></span>
          {art && <span className="shrink-0 text-sm">{own.eur(value)}</span>}
        </span>
        <span className="text-sm text-muted-foreground">{count}</span>
        {owned > 0 && <Progress pct={pct} label={`Avance de ${set.name}`} className="mt-1" />}
      </span>
    </a>
  );
}
