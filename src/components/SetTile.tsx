import type { MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { coverUrl, num } from "../lib/cards";

/** El símbolo de la expansión se llena de oro, de abajo arriba, según lo que tienes de ella. */
export function SetSymbol({ set, pct = 0, size = 40 }: { set: MtgSet | undefined; pct?: number; size?: number }) {
  const fill = pct <= 0 ? 0 : Math.min(100, Math.max(8, pct));
  return (
    <span className={`symbol ${pct >= 100 ? "full" : ""}`} style={{ width: size, height: size }} aria-hidden="true">
      {set?.icon_svg_uri && <>
        <img src={set.icon_svg_uri} alt="" loading="lazy" className="symbol-empty" />
        <img src={set.icon_svg_uri} alt="" loading="lazy" className="symbol-fill" style={{ clipPath: `inset(${100 - fill}% 0 0 0)` }} />
      </>}
    </span>
  );
}

export function useSetCount(set: MtgSet) {
  const { progress, prefs } = useStore();
  const p = progress.get(set.code);
  const owned = (prefs.baseOnly ? p?.ownedBase : p?.owned) ?? 0;
  const total = prefs.baseOnly ? set.total_base : set.total;
  return { owned, total, pct: total ? (owned / total) * 100 : 0 };
}

export function SetTile({ set }: { set: MtgSet }) {
  const { owned, total, pct } = useSetCount(set);
  const cover = coverUrl(set);
  return (
    <a className="set-tile" href={`#/expansiones/${encodeURIComponent(set.code)}`}>
      <SetSymbol set={set} pct={pct} size={42} />
      <span className="set-tile-text">
        <strong>{set.name}</strong>
        <span>{total === 0 ? (set.cards_synced_at ? "Sin cartas todavía" : "Descargando cartas…") : pct >= 100 ? `Sellada: tienes las ${num(total)}` : owned > 0 ? <><b>{num(owned)}</b> de {num(total)}</> : `${num(total)} cartas`}</span>
      </span>
      {cover && <img className="set-tile-art" src={cover} alt="" loading="lazy" decoding="async" title={set.cover_artist ? `Ilustración de ${set.cover_artist}` : undefined} />}
    </a>
  );
}
