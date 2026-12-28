import { useEffect, useMemo, useState } from "react";
import { errorText, fetchSetCards, type Card } from "../lib/api";
import { useStore } from "../lib/store";
import { eur, normalize, num, RARITY_ORDER, shortDate } from "../lib/cards";
import { RARITY_LABEL_MAP } from "../lib/mtg";
import { IconChevronLeft, ProgressBar } from "../components/ui";
import { SetSymbol, useSetCount } from "../components/SetTile";
import { VersionToggle } from "../components/VersionToggle";
import { ViewToggle } from "../components/ViewToggle";
import { CardList } from "../components/CardTile";
import { CardModal } from "../components/CardModal";
import type { MtgSet } from "../lib/api";

type Tab = "all" | "owned" | "missing" | "dup";

export function SetView({ code }: { code: string }) {
  const { setMap } = useStore();
  const set = setMap.get(code);
  return (
    <div className="view-stack">
      <a className="back" href="#/expansiones"><IconChevronLeft size={16} /> Expansiones</a>
      {set ? <SetContent set={set} /> : <p className="muted">No encuentro esa expansión.</p>}
    </div>
  );
}

function SetContent({ set }: { set: MtgSet }) {
  const { byCard, progress, prefs } = useStore();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [rarity, setRarity] = useState("");
  const [sort, setSort] = useState("number");
  const [open, setOpen] = useState<Card | null>(null);
  const { owned, total, pct } = useSetCount(set);

  useEffect(() => {
    let live = true;
    fetchSetCards(set.code).then((c) => live && setCards(c)).catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [set.code]);

  const copiesOf = (id: string) => (byCard.get(id) ?? []).reduce((n, i) => n + i.quantity, 0);
  const scope = useMemo(() => (cards ?? []).filter((c) => !prefs.baseOnly || c.is_base), [cards, prefs.baseOnly]);
  const counts = useMemo(() => {
    let own = 0, dup = 0, cost = 0, unpriced = 0;
    for (const c of scope) {
      const n = copiesOf(c.id);
      if (n > 0) own++;
      else if (c.eur_min === null) unpriced++;
      else cost += c.eur_min;
      if (n > 1) dup++;
    }
    return { own, dup, cost, unpriced };
  }, [scope, byCard]);

  const shown = useMemo(() => {
    const text = normalize(q);
    const list = scope.filter((c) => {
      const n = copiesOf(c.id);
      if (tab === "owned" && n === 0) return false;
      if (tab === "missing" && n > 0) return false;
      if (tab === "dup" && n < 2) return false;
      if (rarity && c.rarity !== rarity) return false;
      return !text || normalize(`${c.name} ${c.name_es ?? ""}`).includes(text) || c.collector_number === text;
    });
    if (sort === "price") list.sort((a, b) => (b.eur_min ?? -1) - (a.eur_min ?? -1));
    if (sort === "cheap") list.sort((a, b) => (a.eur_min ?? 1e9) - (b.eur_min ?? 1e9));
    return list;
  }, [scope, byCard, tab, q, rarity, sort]);

  const tabs: [Tab, string, number][] = [["all", "Todas", scope.length], ["missing", "Me faltan", scope.length - counts.own], ["owned", "Tengo", counts.own], ["dup", "Repetidas", counts.dup]];
  const rarities = RARITY_ORDER.filter((r) => scope.some((c) => c.rarity === r));

  return (
    <>
      <section className="panel panel-framed set-head">
        <div className="set-tile-head">
          <SetSymbol set={set} size={32} />
          <div><h1>{set.name}</h1><p className="muted">{set.code.toUpperCase()} · {shortDate(set.released_at)}</p></div>
        </div>
        <ProgressBar value={pct} size="lg" tone={pct >= 100 ? "gold" : "emerald"} label={`Progreso de ${set.name}`} />
        <div className="metric-strip">
          <div className="metric-cell"><span className="metric-label">Tengo</span><span className="metric-value emerald">{num(owned)} / {num(total)}</span></div>
          <div className="metric-cell"><span className="metric-label">Valor de las mías</span><span className="metric-value gold">{eur(progress.get(set.code)?.value ?? 0)}</span></div>
          <div className="metric-cell"><span className="metric-label">Completarla cuesta</span><span className="metric-value">{cards ? eur(counts.cost) : "…"}</span>
            {counts.unpriced > 0 && <span className="metric-sub">{counts.unpriced} sin precio, no incluidas</span>}</div>
        </div>
      </section>

      <div className="row-between">
        <div className="tab-strip scroll" role="group" aria-label="Filtrar cartas">
          {tabs.map(([id, label, n]) => <button type="button" key={id} className={`tab-chip ${tab === id ? "active" : ""}`} aria-pressed={tab === id} onClick={() => setTab(id)}>{label} {num(n)}</button>)}
        </div>
        <div className="row"><VersionToggle /><ViewToggle /></div>
      </div>
      <div className="filters">
        <input type="search" placeholder="Nombre o número" aria-label="Buscar en la expansión" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Rareza" value={rarity} onChange={(e) => setRarity(e.target.value)}>
          <option value="">Toda rareza</option>{rarities.map((r) => <option key={r} value={r}>{RARITY_LABEL_MAP[r]}</option>)}
        </select>
        <select aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="number">Por número</option><option value="price">Más caras</option><option value="cheap">Más baratas</option>
        </select>
      </div>

      {error && <div className="notice notice-bronze" role="alert">{error}</div>}
      {!cards && !error && <p className="muted">Cargando cartas…</p>}
      {cards?.length === 0 && <p className="muted">{set.cards_synced_at ? "Todavía no hay cartas publicadas de esta expansión." : "Las cartas de esta expansión se están descargando. Vuelve en un rato."}</p>}
      {cards && cards.length > 0 && shown.length === 0 && <p className="muted">{tab === "missing" && !q && !rarity ? "¡Completa! No te falta ninguna." : "No hay cartas con estos filtros."}</p>}
      <CardList key={`${tab}${rarity}${sort}${prefs.baseOnly}`} cards={shown} copiesOf={copiesOf} onOpen={setOpen} priceOf={(c) => c.eur ?? c.eur_min} />
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </>
  );
}
