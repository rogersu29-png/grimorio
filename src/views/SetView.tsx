import { useEffect, useMemo, useState } from "react";
import { errorText, fetchSetCards, type Card, type MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { coverUrl, eur, normalize, num, rankOf, RARITY_ORDER, shortDate } from "../lib/cards";
import { RARITY_LABEL_MAP } from "../lib/mtg";
import { IconChevronLeft } from "../components/ui";
import { SetSymbol, useSetCount } from "../components/SetTile";
import { SealMeter } from "../components/Marca";
import { Segmented } from "../components/Segmented";
import { FilterButton, VersionToggle, ViewToggle } from "../components/Toggles";
import { CardList } from "../components/CardTile";
import { CardModal } from "../components/CardModal";

type Tab = "all" | "missing" | "owned" | "dup";

export function SetView({ code }: { code: string }) {
  const { setMap } = useStore();
  const set = setMap.get(code);
  return set ? <SetContent set={set} /> : <p className="quiet">No encuentro esa expansión. <a href="#/expansiones">Ver todas</a></p>;
}

function SetContent({ set }: { set: MtgSet }) {
  const { byCard, progress, prefs } = useStore();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [filters, setFilters] = useState(false);
  const [q, setQ] = useState("");
  const [rarity, setRarity] = useState("");
  const [sort, setSort] = useState("number");
  const [open, setOpen] = useState<Card | null>(null);
  const { owned, total, pct } = useSetCount(set);
  const cover = coverUrl(set);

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

  const rarities = RARITY_ORDER.filter((r) => scope.some((c) => c.rarity === r));
  const missing = scope.length - counts.own;
  const value = progress.get(set.code)?.value ?? 0;
  const active = Number(!!q) + Number(!!rarity) + Number(sort !== "number");

  return (
    <div className="stack">
      <header className={`hero ${cover ? "" : "plain"}`}>
        <a className="back" href="#/expansiones"><IconChevronLeft size={18} />El Archivo</a>
        {cover && <figure><img src={cover} alt="" />{set.cover_artist && <figcaption>Ilustración de {set.cover_artist}</figcaption>}</figure>}
        <div className="hero-text">
          <SealMeter pct={pct} size={104}><SetSymbol set={set} pct={pct} size={46} /></SealMeter>
          <div>
            <h1>{set.name}</h1>
            <p className="quiet">{shortDate(set.released_at)}{total > 0 && <span className="rank">{rankOf(pct)}</span>}</p>
          </div>
          <p className="tally">
            {!cards ? <>Tienes <b>{num(owned)}</b> de {num(total)}</> : missing === 0 && scope.length > 0
              ? <><b>Sellada.</b> Tienes las {num(scope.length)} cartas, que valen {eur(value)}.</>
              : <>Tienes <b>{num(counts.own)}</b> de {num(scope.length)}{value > 0 && <> ({eur(value)})</>}. Completarla cuesta unos <b>{eur(counts.cost)}</b>{counts.unpriced > 0 && <>, sin contar {counts.unpriced} cartas que no tienen precio</>}.</>}
          </p>
        </div>
      </header>

      <div className="toolbar">
        <Segmented label="Qué cartas ver" value={tab} onChange={setTab} options={[
          { id: "all", label: "Todas", count: num(scope.length) }, { id: "missing", label: "Me faltan", count: num(missing) },
          { id: "owned", label: "Tengo", count: num(counts.own) }, { id: "dup", label: "Repetidas", count: num(counts.dup) }]} />
        <FilterButton open={filters} active={active} onClick={() => setFilters(!filters)} />
      </div>
      {filters && (
        <div className="filters">
          <input type="search" placeholder="Nombre o número" aria-label="Buscar en la expansión" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Rareza" value={rarity} onChange={(e) => setRarity(e.target.value)}><option value="">Toda rareza</option>{rarities.map((r) => <option key={r} value={r}>{RARITY_LABEL_MAP[r]}</option>)}</select>
          <select aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value)}><option value="number">Por número</option><option value="price">Más caras primero</option><option value="cheap">Más baratas primero</option></select>
          <VersionToggle /><ViewToggle />
        </div>
      )}

      {error && <div className="notice" role="alert">{error}</div>}
      {!cards && !error && <p className="quiet">Cargando cartas…</p>}
      {cards?.length === 0 && <p className="quiet">{set.cards_synced_at ? "Todavía no hay cartas publicadas de esta expansión." : "Las cartas de esta expansión se están descargando. Vuelve en un rato."}</p>}
      {cards && cards.length > 0 && shown.length === 0 && <p className="quiet">{tab === "missing" && !active ? "No te falta ninguna." : tab === "owned" && !active ? "Aún no tienes ninguna. En «Todas», pulsa + en las que tengas." : tab === "dup" && !active ? "No tienes cartas repetidas de esta expansión." : "No hay cartas con estos filtros."}</p>}
      <CardList key={`${tab}${rarity}${sort}${prefs.baseOnly}`} cards={shown} copiesOf={copiesOf} onOpen={setOpen} lit={tab === "missing"} />
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
