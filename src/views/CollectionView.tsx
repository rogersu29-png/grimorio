import { Suspense, useMemo, useState } from "react";
import { ChevronRight, Layers } from "lucide-react";
import { TopActions } from "../components/TopActions";
import { BoxesSkeleton, DecksView } from "./DecksView";
import { filters } from "../lib/filters";
import { later } from "../lib/later";
import { ExpansionsView } from "./ExpansionsView";
import type { Card, Item } from "../lib/api";
import { useStore } from "../lib/store";
import { inPeriod, moveOf, priceIndex } from "../lib/value";
import { cardText, copiesOf, displayName, finishLabel, groupOf, itemValue, langLabel, matchesPicks, normalize, num, percent, plural, shortDate, sparesOf, totalVariation, variation } from "../lib/cards";
import { FilterBar, PickBar, VersionField, ViewField } from "../components/FilterBar";
import { HistoryChart } from "../components/HistoryChart";
import { ValueRing } from "../components/ValueRing";
import { EyeButton, useOwn } from "../components/Own";
import { CopiesToggle, SingleList } from "../components/Copies";
import { CardList } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { SetRow, setHref } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { Empty } from "../components/ui/display";
import { Chips, Segmented, SelectField } from "../components/ui/fields";
import { SORTS, SortField, compareCards, type Dir, type SortOption } from "../components/SortField";

const ShopView = later(() => import("./ShelfView").then((m) => ({ default: m.ShopView }))), EventsView = later(() => import("./ShelfView").then((m) => ({ default: m.EventsView })));

export type CollectionTab = "expansiones" | "cartas" | "repetidas" | "mazos";
export type DeckPart = "mios" | "preconstruidos" | "torneos";
const PARTS: { id: DeckPart; label: string }[] = [{ id: "mios", label: "Tus mazos" }, { id: "preconstruidos", label: "Preconstruidos" }, { id: "torneos", label: "De torneo" }];
const EMPTY = { q: "", set: "", colors: [] as string[], rarities: [] as string[], finish: "", lang: "", sort: "recent", dir: "down" as Dir };
const MY_SORTS: SortOption[] = [
  { code: "recent", label: "Fecha en que la añadiste", up: "Más antiguas", down: "Más recientes", start: "down" },
  { ...SORTS.number, label: "Expansión y número" }, SORTS.name,
  { code: "value", label: "Valor de tus copias", up: "Menos valor", down: "Más valor", start: "down" },
  { code: "move", label: "Subida o bajada", up: "Más han bajado", down: "Más han subido", start: "down" }, SORTS.mana
];
const memory = filters(EMPTY);

const TABS: { id: CollectionTab; label: string }[] = [{ id: "expansiones", label: "Expansiones" }, { id: "cartas", label: "Cartas" }, { id: "repetidas", label: "Repetidas" }, { id: "mazos", label: "Mazos" }];
const HREF: Record<CollectionTab, string> = { expansiones: "#/coleccion", cartas: "#/coleccion/cartas", repetidas: "#/coleccion/repetidas", mazos: "#/mazos" };

export function CollectionView({ tab, part = "mios" }: { tab: CollectionTab; part?: DeckPart }) {
  const { items } = useStore(), none = items.length === 0, [searching, setSearching] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between"><h1>Álbum</h1><TopActions /></div>
      <Segmented label="Qué ver" className="collection-tabs lg:max-w-xl [&>button]:flex-auto max-[350px]:[&>button]:text-xs" value={tab} onValue={(t) => { window.location.hash = HREF[t]; }} options={TABS} />
      {tab === "mazos" ? <>
        <div className="deck-parts -mt-2"><Chips label="Qué mazos ver" value={part} onValue={(p) => { window.location.hash = p === "mios" ? "#/mazos" : `#/mazos/${p}`; }} options={PARTS} /></div>
        <Suspense fallback={<BoxesSkeleton n={6} />}>{part === "preconstruidos" ? <ShopView /> : part === "torneos" ? <EventsView /> : <DecksView />}</Suspense></> : <>
        {/* Al buscar, los resultados salen justo debajo de lo que se escribe. */}
        {!none && !(tab === "expansiones" && searching) && (tab === "expansiones" ? <Summary /> : tab === "repetidas" ? <SpareLine /> : <SummaryLine />)}
        {none && tab === "expansiones" && <p className="max-w-prose text-muted-foreground">Abre una expansión y pulsa + en cada carta que tengas.</p>}
        {tab === "expansiones" ? <ExpansionsView onSearch={setSearching} /> : !none ? <MyCards key={tab} dup={tab === "repetidas"} />
          : <Empty icon={<Layers size={32} strokeWidth={1.5} />} title="Aún no has añadido cartas" text="Añádelas desde una expansión, buscándolas por su nombre o con el escáner.">
            <Button asChild><a href="#/coleccion">Ver expansiones</a></Button><Button asChild variant="outline"><a href="#/mercado">Buscar una carta</a></Button></Empty>}
      </>}
    </div>
  );
}

/** Lo que vale ahora y cuánto ha cambiado: en 30 días o, hasta tener dos días guardados, respecto al precio que tenían ayer estas mismas cartas. */
function useTotals() {
  const { items, refs, valuation } = useStore(), total = items.reduce((n, i) => n + itemValue(i), 0);
  const { points, full } = inPeriod(valuation, "30"), move = moveOf(points), daily = move ? null : totalVariation(items, refs);
  const ring = move ?? (daily && { pct: daily.now / daily.prev - 1, diff: daily.now - daily.prev, flow: 0 });
  const since = move ? (full ? "en 30 días" : `desde el ${shortDate(points[0].day)}`) : daily ? `desde el ${shortDate(daily.since)}` : null;
  return { total, points, full, ring, since };
}

/** En Cartas lo primero son las cartas: el resumen cabe en una línea. */
function SummaryLine() {
  const { items, byCard } = useStore(), { total, ring, since } = useTotals(), own = useOwn(), up = ring && Math.round(ring.pct * 1000) / 10;
  return (
    <div className="summary-line glass flex items-stretch rounded-xl transition-colors hover:border-input">
    <EyeButton className="ml-1 self-center" />
    <a href="#/coleccion/valor" className="flex min-h-16 min-w-0 flex-1 items-center gap-4 rounded-r-xl py-2 pr-3 pl-1 -outline-offset-2 active:bg-muted">
      <span className="min-w-0 flex-1"><strong className="block text-xl leading-7 font-semibold">{own.eur(total)}</strong>{ring && <span className="block truncate text-xs text-muted-foreground"><span className={up! > 0 ? "text-(--up)" : up! < 0 ? "text-(--down)" : undefined}>{up !== 0 && <span aria-hidden="true">{up! > 0 ? "▲ " : "▼ "}</span>}{up! > 0 ? "+" : up! < 0 ? "−" : ""}{num(Math.abs(up!))} %</span> {since}</span>}</span>
      <span className="shrink-0 text-right"><span className="block text-sm font-medium">{plural(copiesOf(items), "carta", "cartas")}</span><span className="block text-xs text-muted-foreground">{plural(byCard.size, "distinta", "distintas")}</span></span>
      <ChevronRight size={20} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden="true" />
    </a>
    </div>
  );
}

/** Lo que valen las repetidas: de cada carta se guarda la copia de más valor y cuentan las demás. */
function SpareLine() {
  const { items } = useStore(), own = useOwn(), s = useMemo(() => sparesOf(items), [items]);
  if (!s.cards) return null;
  return (
    <div className="spare-line glass flex min-h-16 items-center gap-1 rounded-xl py-2 pr-4 pl-1">
      <EyeButton />
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4">
        <p><span className="block text-xs text-muted-foreground">Valor de tus repetidas</span><strong className="block text-xl leading-7 font-semibold">{own.eur(s.spareValue)}</strong></p>
        <p className="text-right"><span className="block text-sm font-medium">{plural(s.spare, "copia repetida", "copias repetidas")}</span><span className="block text-xs text-muted-foreground">de {plural(s.cards, "carta", "cartas")}</span></p>
      </div>
    </div>
  );
}

/** Cabecera: el círculo con el valor y su cambio en 30 días; al lado, cuántas cartas hay y el avance de la última expansión tocada. */
function Summary() {
  const { items, sets, progress, byCard, prefs, historyOk } = useStore(), { total, points, full, ring, since } = useTotals(), own = useOwn();
  // La última expansión a la que se añadió una carta.
  const last = useMemo(() => {
    const code = items.reduce<Item | null>((a, i) => (!a || i.created_at > a.created_at ? i : a), null)?.card.set_code;
    const set = sets.find((s) => s.code === code), p = code ? progress.get(code) : undefined;
    return set && p ? { set, owned: prefs.baseOnly ? p.ownedBase : p.owned, total: prefs.baseOnly ? set.total_base : set.total } : null;
  }, [items, sets, progress, prefs.baseOnly]);

  const fact = "flex min-w-0 flex-col gap-1 py-4";
  return (
    <section className="summary glass relative flex items-center gap-4 rounded-xl py-3 pr-4 pl-3 lg:gap-10 lg:px-8 lg:py-6">
      <a href="#/coleccion/valor" className="rounded-full transition-[scale,background-color] hover:bg-foreground/3 active:scale-[.98]" aria-label={`Valor de tu álbum: ${own.say(total)}. Ver el detalle`}>
        <ValueRing index={priceIndex(points)} total={total} move={ring} note={since ?? (historyOk ? "Mañana verás aquí el primer cambio" : "No se ha podido cargar el histórico")} />
      </a>
      {points.length > 1 && <div className="hidden min-w-0 flex-1 lg:block"><HistoryChart points={points} height={168} own title="Valor del álbum" idle={full ? "Últimos 30 días" : `Desde el ${shortDate(points[0].day)}`} /></div>}
      <div className="flex min-w-0 flex-1 flex-col divide-y divide-border lg:max-w-52">
        <div className={fact}><span className="text-xs text-muted-foreground">Cartas</span><strong className="text-xl leading-7 font-semibold">{num(copiesOf(items))}</strong><span className="text-xs text-muted-foreground">{plural(byCard.size, "distinta", "distintas")}</span></div>
        {last && <a href={setHref(last.set.code)} className={`${fact} transition-colors hover:text-foreground active:opacity-80`}><span className="text-xs text-muted-foreground">Progreso</span><strong className="text-xl leading-7 font-semibold">{percent(last.owned, last.total)}</strong><span className="truncate text-xs text-muted-foreground">{last.set.name}</span></a>}
      </div>
      <EyeButton className="absolute top-1 right-1" />
    </section>
  );
}

function MyCards({ dup }: { dup: boolean }) {
  const { items, setMap, prefs, refs } = useStore(), own = useOwn();
  const [f, setF] = useState({ ...memory });
  const [open, setOpen] = useState<Card | null>(null);
  const upd = (p: Partial<typeof EMPTY>) => { Object.assign(memory, p); setF({ ...memory }); };

  const mySets = useMemo(() => [...new Set(items.map((i) => i.card.set_code))].map((c) => ({ code: c, label: setMap.get(c)?.name ?? c })).sort((a, b) => a.label.localeCompare(b.label)), [items, setMap]);
  const langs = useMemo(() => [...new Set(items.map((i) => i.language))], [items]);
  const rows = useMemo(() => {
    const text = normalize(f.q);
    const m = new Map<string, { card: Card; copies: number; value: number; last: string; move: number; lines: Item[] }>();
    for (const i of items) {
      const c = i.card;
      if (f.set && c.set_code !== f.set) continue;
      if (f.finish && i.finish !== f.finish) continue;
      if (f.lang && i.language !== f.lang) continue;
      if (!matchesPicks(c, f.colors, f.rarities)) continue;
      if (text && !normalize(cardText(c)).includes(text)) continue;
      const r = m.get(c.id) ?? { card: c, copies: 0, value: 0, last: "", move: 0, lines: [] };
      const v = variation(c, i.finish, refs.get(c.id));
      if (v) r.move += (v.now - v.prev) * i.quantity;
      r.lines.push(i);
      r.copies += i.quantity;
      r.value += itemValue(i);
      if (i.created_at > r.last) r.last = i.created_at;
      m.set(c.id, r);
    }
    const s = f.dir === "up" ? 1 : -1, cards = compareCards(f.sort, f.dir, prefs.language, (c) => c.eur_min);
    const newestSet = (a: Row, b: Row) => (setMap.get(b.card.set_code)?.released_at ?? "").localeCompare(setMap.get(a.card.set_code)?.released_at ?? "") || a.card.set_code.localeCompare(b.card.set_code);
    const by: Record<string, (a: Row, b: Row) => number> = {
      recent: (a, b) => s * a.last.localeCompare(b.last),
      value: (a, b) => s * (a.value - b.value),
      move: (a, b) => s * (a.move - b.move),
      // El número solo tiene sentido dentro de su expansión: primero la expansión, luego el número.
      number: (a, b) => newestSet(a, b) || cards(a.card, b.card),
      name: (a, b) => cards(a.card, b.card),
      mana: (a, b) => cards(a.card, b.card)
    };
    type Row = { card: Card; copies: number; value: number; last: string; move: number; lines: Item[] };
    const list = [...m.values()];
    // En Repetidas solo cuentan las que sobran: también al ordenar por valor.
    return (dup ? list.filter((r) => r.copies > 1).map((r) => ({ ...r, value: sparesOf(r.lines).spareValue })) : list).sort(by[f.sort]);
  }, [items, f, dup, prefs.language, setMap, refs]);

  const map = useMemo(() => new Map(rows.map((r) => [r.card.id, r])), [rows]);
  const spare = useMemo(() => sparesOf(dup ? rows.flatMap((r) => r.lines) : []), [rows, dup]), some = !!f.q || [f.set, f.colors.length, f.rarities.length, f.finish, f.lang].some(Boolean);
  const sorted = f.sort !== EMPTY.sort || f.dir !== EMPTY.dir;
  const active = [f.set, f.colors.length, f.rarities.length, f.finish, f.lang, sorted].filter(Boolean).length;
  const reset = () => upd({ ...EMPTY, q: f.q });
  return (
    <>
      <FilterBar q={f.q} onQ={(q) => upd({ q })} label={dup ? "Buscar en tus repetidas" : "Buscar en tus cartas"} active={active} result={`Ver ${plural(rows.length, "carta", "cartas")}`} onReset={reset}>
        <SortField options={dup ? MY_SORTS.map((o) => (o.code === "value" ? { ...o, label: "Valor de las repetidas" } : o)) : MY_SORTS} sort={f.sort} dir={f.dir} onSort={(sort, dir) => upd({ sort, dir })} />
        <SelectField label="Expansión" value={f.set} onValue={(set) => upd({ set })} options={[{ code: "", label: "Todas" }, ...mySets]} />
        <SelectField label="Acabado" value={f.finish} onValue={(finish) => upd({ finish })} options={[{ code: "", label: "Todos" }, ...["nonfoil", "foil", "etched"].map((x) => ({ code: x, label: finishLabel(x) }))]} />
        <SelectField label="Idioma" value={f.lang} onValue={(lang) => upd({ lang })} options={[{ code: "", label: "Todos" }, ...langs.map((l) => ({ code: l, label: langLabel(l) }))]} />
        <ViewField />
      </FilterBar>
      <PickBar colors={f.colors} rarities={f.rarities} onColors={(colors) => upd({ colors })} onRarities={(rarities) => upd({ rarities })} />
      {rows.length === 0 ? (
        f.q || active - Number(sorted) > 0
          ? <Empty icon={<Layers size={32} strokeWidth={1.5} />} title="Ninguna carta coincide" text="Prueba con otro nombre o quita los filtros."><Button variant="outline" onClick={() => upd(EMPTY)}>Quitar todo</Button></Empty>
          : <Empty icon={<Layers size={32} strokeWidth={1.5} />} title="No tienes repetidas" text="Cuando tengas más de una copia de una carta, aparecerá aquí." />
      ) : <>
        {dup && some && <p className="spare-some text-sm text-muted-foreground">{plural(spare.spare, "copia repetida", "copias repetidas")} de {plural(rows.length, "carta", "cartas")}: {own.eur(spare.spareValue)}.</p>}
        {dup && <CopiesToggle />}
        {dup && prefs.copies === "single" ? <SingleList items={rows.flatMap((r) => r.lines)} spare onOpen={setOpen} />
          : <CardList cards={rows.map((r) => r.card)} copies={(id) => map.get(id)?.copies ?? 0} priceOf={(c) => map.get(c.id)?.value ?? null} note={dup ? (c) => plural((map.get(c.id)?.copies ?? 1) - 1, "repetida", "repetidas") : undefined} onOpen={setOpen} showSet />}
      </>}
      {open && <CardPanel card={open} list={rows.map((r) => ({ card: r.card }))} onClose={() => setOpen(null)} />}
    </>
  );
}
