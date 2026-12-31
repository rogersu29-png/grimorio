import type { MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { num, percent } from "../lib/cards";
import { useOwn } from "./Own";

/** El símbolo de la expansión en oro, como en una carta rara. La imagen solo da la silueta. */
export const SetSymbol = ({ set, size = 24 }: { set: MtgSet | undefined; size?: number }) =>
  set?.icon_svg_uri ? <span className="set-symbol" style={{ width: size, height: size, "--shape": `url("${set.icon_svg_uri}")` } as React.CSSProperties} aria-hidden="true" /> : null;

/** El símbolo en su medalla. El aro es la parte que ya se tiene. */
export function Medal({ set, pct, size }: { set: MtgSet; pct: number; size: number }) {
  const v = Math.max(0, Math.min(100, pct)), bar = v > 0 ? { role: "progressbar", "aria-label": `Avance de ${set.name}`, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(v) } : {};
  // Con una sola carta de cientos, el aro también se ve empezado.
  return <span className="medal" {...bar} style={{ width: size, height: size, "--pct": v > 0 ? Math.max(3, v) : 0 } as React.CSSProperties}><SetSymbol set={set} size={Math.round(size * 0.5)} /></span>;
}

export function useSetCount(set: MtgSet) {
  const { progress, prefs } = useStore();
  const p = progress.get(set.code);
  const owned = (prefs.baseOnly ? p?.ownedBase : p?.owned) ?? 0;
  const total = prefs.baseOnly ? set.total_base : set.total;
  return { owned, total, pct: total ? (owned / total) * 100 : 0, value: p?.value ?? 0 };
}

export const setHref = (code: string) => `#/expansiones/${encodeURIComponent(code)}`;

/** Una expansión en una fila, para el listado completo. */
export function SetRow({ set }: { set: MtgSet }) {
  const { owned, total, pct } = useSetCount(set);
  const count = total === 0 ? (set.cards_synced_at ? "Sin cartas todavía" : "Descargando cartas…")
    : pct >= 100 ? `Completa, ${num(total)} cartas` : owned > 0 ? `${num(owned)} de ${num(total)}` : `${num(total)} cartas`;
  return (
    <a href={setHref(set.code)} className="flex items-center gap-4 rounded-lg p-2 transition-colors hover:bg-(--tint) active:bg-(--tint)">
      <Medal set={set} pct={pct} size={46} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5"><strong className="truncate font-medium">{set.name}</strong><span className="text-sm text-muted-foreground">{count}</span></span>
      {owned > 0 && pct < 100 && <span className="shrink-0 text-sm font-medium text-(--title-soft)">{percent(owned, total)}</span>}
    </a>
  );
}

/** Una expansión empezada: su medalla sobre un escudo, con lo reunido y lo que vale. */
export function SetShield({ set }: { set: MtgSet }) {
  const { owned, total, pct, value } = useSetCount(set), own = useOwn();
  return (
    <a href={setHref(set.code)} className="shield relative isolate flex h-full flex-col items-center px-2 pt-12 pb-5 text-center -outline-offset-2" title={set.name}>
      <svg viewBox="0 0 100 136" preserveAspectRatio="none" className="plate absolute inset-0 -z-10 size-full" aria-hidden="true">
        <path vectorEffect="non-scaling-stroke" d="M9 1H91Q91 7.5 99 7.5V121L50 135 1 121V7.5Q9 7.5 9 1Z" /><path vectorEffect="non-scaling-stroke" d="M12.5 4.5H87.5Q88 10.5 95.5 10.5V118.5L50 131.5 4.5 118.5V10.5Q12 10.5 12.5 4.5Z" />
      </svg>
      <span className="absolute -top-2.5"><Medal set={set} pct={pct} size={54} /></span>
      <b className="font-display text-base leading-5 font-bold tracking-wider">{set.code.toUpperCase()}</b>
      <span className="mt-0.5 mb-auto line-clamp-2 text-xs leading-4 break-words text-muted-foreground">{set.name}</span>
      <span className="mt-1.5 text-xs leading-4 text-(--title-soft)">{num(owned)} de {num(total)}</span>
      <span className="text-sm leading-5 font-medium">{own.eur(value)}</span>
    </a>
  );
}
