import type { MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { num } from "../lib/cards";
import { SET_TYPE_LABELS } from "../lib/mtg";
import { IconExpansions, ProgressBar } from "./ui";

export function SetSymbol({ set, size = 24 }: { set: MtgSet | undefined; size?: number }) {
  return (
    <span className="set-symbol-box" style={{ width: size + 14, height: size + 14 }}>
      {set?.icon_svg_uri ? <img src={set.icon_svg_uri} alt="" className="set-symbol-img" loading="lazy" style={{ width: size, height: size }} /> : <IconExpansions size={size - 4} />}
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
  return (
    <a className={`set-card ${owned > 0 ? "synced" : ""}`} href={`#/expansiones/${encodeURIComponent(set.code)}`}>
      <div className="set-tile-head">
        <SetSymbol set={set} />
        <div className="ledger-text">
          <strong title={set.name}>{set.name}</strong>
          <small>{set.code.toUpperCase()} · {set.released_at?.slice(0, 4) ?? "—"} · {SET_TYPE_LABELS[set.set_type] ?? "Otra"}</small>
        </div>
      </div>
      <div>
        <div className="row-between set-tile-count">
          <span>{total ? `${num(owned)} de ${num(total)}` : set.cards_synced_at ? "Sin cartas publicadas" : "Descargando cartas…"}</span>
          {total > 0 && <span className="mono">{pct > 0 && pct < 1 ? "<1" : Math.floor(pct)} %</span>}
        </div>
        <ProgressBar value={pct} tone={pct >= 100 ? "gold" : "emerald"} label={`Progreso de ${set.name}`} />
      </div>
    </a>
  );
}
