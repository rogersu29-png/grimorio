import { useMemo, useState } from "react";
import { Layers, ScanLine, Settings } from "lucide-react";
import type { Card, Item } from "../lib/api";
import { useStore } from "../lib/store";
import { inPeriod, moveOf, priceIndex } from "../lib/value";
import { copiesOf, displayName, eur, finishLabel, groupOf, itemValue, langLabel, matchesPicks, normalize, num, percent, plural, shortDate, totalVariation, variation } from "../lib/cards";
import { FilterBar, PickBar, VersionField, ViewField } from "../components/FilterBar";
import { HistoryChart } from "../components/HistoryChart";
import { ValueRing } from "../components/ValueRing";
import { CopiesToggle, SingleList } from "../components/Copies";
import { CardList } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { SetRow, setHref } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { Empty } from "../components/ui/display";
import { Segmented, SelectField } from "../components/ui/fields";
import { SORTS, SortField, compareCards, type Dir, type SortOption } from "../components/SortField";

export type CollectionTab = "expansiones" | "cartas" | "repetidas";
const EMPTY = { q: "", set: "", colors: [] as string[], rarities: [] as string[], finish: "", lang: "", sort: "recent", dir: "down" as Dir };
const MY_SORTS: SortOption[] = [
  { code: "recent", label: "Fecha en que la añadiste", up: "Más antiguas", down: "Más recientes", start: "down" },
  { ...SORTS.number, label: "Expansión y número" }, SORTS.name,
  { code: "value", label: "Valor de tus copias", up: "Menos valor", down: "Más valor", start: "down" },
  { code: "move", label: "Subida o bajada", up: "Más han bajado", down: "Más han subido", start: "down" }, SORTS.mana
];
// Se conservan al entrar en una expansión y volver.
const memory = { cards: { ...EMPTY }, sets: { q: "", sort: "recent" } };

/** En el móvil, Ajustes se abre desde aquí: en la barra de abajo no caben seis secciones. */
const Title = () => (
  <div className="flex items-center justify-between"><h1>Colección</h1><span className="flex items-center"><Button asChild variant="ghost" className="px-3 text-foreground"><a href="#/escanear" aria-label="Escanear cartas"><ScanLine size={20} strokeWidth={1.75} />Escanear</a></Button><Button asChild variant="ghost" size="icon" className="-mr-2 md:hidden"><a href="#/ajustes" aria-label="Ajustes"><Settings size={20} strokeWidth={1.75} /></a></Button></span></div>
);

export function CollectionView({ tab }: { tab: CollectionTab }) {
  const { items, sets } = useStore();
  const latest = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return sets.filter((s) => groupOf(s) === "main" && s.total > 40 && s.released_at && s.released_at <= today).slice(0, 5);
  }, [sets]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <Title />
        <Empty icon={<Layers size={32} strokeWidth={1.5} />} title="Aún no has añadido cartas" text="Abre una expansión y pulsa + en cada carta que tengas. También puedes buscarlas por su nombre.">
          <Button asChild><a href="#/expansiones">Ver expansiones</a></Button><Button asChild variant="outline"><a href="#/mercado">Buscar una carta</a></Button>
        </Empty>
        <section><h2 className="mb-2">Últimas expansiones</h2><div className="-mx-2 grid grid-cols-1 md:grid-cols-2 md:gap-x-4">{latest.map((s) => <SetRow key={s.code} set={s} />)}</div></section>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <Title />
      <Summary />
      <Segmented label="Qué ver" value={tab} onValue={(t) => { window.location.hash = t === "expansiones" ? "#/coleccion" : `#/coleccion/${t}`; }}
        options={[{ id: "expansiones", label: "Expansiones" }, { id: "cartas", label: "Cartas" }, { id: "repetidas", label: "Repetidas" }]} />
      {tab === "expansiones" ? <MySets /> : <MyCards dup={tab === "repetidas"} />}
    </div>
  );
}

/** Cabecera: el círculo con el valor y su cambio en 30 días; al lado, cuántas cartas hay y el avance de la última expansión tocada. */
function Summary() {
  const { items, sets, progress, byCard, prefs, refs, valuation, historyOk } = useStore();
  const total = items.reduce((n, i) => n + itemValue(i), 0);
  const { points, full } = inPeriod(valuation, "30"), move = moveOf(points);
  // Hasta tener dos días guardados, se compara con el precio que tenían ayer estas mismas cartas.
  const daily = move ? null : totalVariation(items, refs);
  const ring = move ?? (daily && { pct: daily.now / daily.prev - 1, diff: daily.now - daily.prev, flow: 0 });
  // La última expansión a la que se añadió una carta.
  const last = useMemo(() => {
    const code = items.reduce<Item | null>((a, i) => (!a || i.created_at > a.created_at ? i : a), null)?.card.set_code;
    const set = sets.find((s) => s.code === code), p = code ? progress.get(code) : undefined;
    return set && p ? { set, owned: prefs.baseOnly ? p.ownedBase : p.owned, total: prefs.baseOnly ? set.total_base : set.total } : null;
  }, [items, sets, progress, prefs.baseOnly]);

  const fact = "flex min-w-0 flex-col gap-1 py-4";
  return (
    <section className="summary glass flex items-center gap-4 rounded-xl py-3 pr-4 pl-3 lg:gap-10 lg:px-8 lg:py-6">
      <a href="#/coleccion/valor" className="rounded-full transition-[scale,background-color] hover:bg-foreground/3 active:scale-[.98]" aria-label={`Valor de tu colección: ${eur(total)}. Ver el detalle`}>
        <ValueRing index={priceIndex(points)} total={total} move={ring} note={move ? (full ? "en 30 días" : `desde el ${shortDate(points[0].day)}`) : daily ? `desde el ${shortDate(daily.since)}` : historyOk ? "Mañana verás aquí el primer cambio" : "No se ha podido cargar el histórico"} />
      </a>
      {points.length > 1 && <div className="hidden min-w-0 flex-1 lg:block"><HistoryChart points={points} height={168} title="Valor de la colección" idle={full ? "Últimos 30 días" : `Desde el ${shortDate(points[0].day)}`} /></div>}
      <div className="flex min-w-0 flex-1 flex-col divide-y divide-border lg:max-w-52">
        <div className={fact}><span className="text-xs text-muted-foreground">Cartas</span><strong className="text-xl leading-7 font-semibold">{num(copiesOf(items))}</strong><span className="text-xs text-muted-foreground">{num(byCard.size)} distintas</span></div>
        {last && <a href={setHref(last.set.code)} className={`${fact} transition-colors hover:text-foreground active:opacity-80`}><span className="text-xs text-muted-foreground">Progreso</span><strong className="text-xl leading-7 font-semibold">{percent(last.owned, last.total)}</strong><span className="truncate text-xs text-muted-foreground">{last.set.name}</span></a>}
      </div>
    </section>
  );
}

function MySets() {
  const { items, sets, progress, prefs } = useStore();
  const [f, setF] = useState({ ...memory.sets });
  const upd = (p: Partial<typeof f>) => { Object.assign(memory.sets, p); setF({ ...memory.sets }); };
  const list = useMemo(() => {
    const q = normalize(f.q), last = new Map<string, string>();
    for (const i of items) if (i.created_at > (last.get(i.card.set_code) ?? "")) last.set(i.card.set_code, i.created_at);
    const pct = (s: (typeof sets)[0]) => { const p = progress.get(s.code)!; return prefs.baseOnly ? p.ownedBase / (s.total_base || 1) : p.owned / (s.total || 1); };
    const by: Record<string, (a: (typeof sets)[0], b: (typeof sets)[0]) => number> = {
      recent: (a, b) => (last.get(b.code) ?? "").localeCompare(last.get(a.code) ?? ""),
      value: (a, b) => progress.get(b.code)!.value - progress.get(a.code)!.value,
      progress: (a, b) => pct(b) - pct(a),
      name: (a, b) => a.name.localeCompare(b.name)
    };
    return sets.filter((s) => progress.has(s.code) && (!q || normalize(s.name).includes(q) || s.code === q)).sort(by[f.sort]);
  }, [items, sets, progress, prefs.baseOnly, f]);
  return (
    <>
      <FilterBar q={f.q} onQ={(q) => upd({ q })} label="Buscar en tus expansiones" active={Number(f.sort !== "recent")} result={`Ver ${plural(list.length, "expansión", "expansiones")}`} onReset={() => upd({ sort: "recent" })}>
        <SelectField label="Ordenar por" value={f.sort} onValue={(sort) => upd({ sort })} options={[{ code: "recent", label: "Última que has tocado" }, { code: "value", label: "Más valor" }, { code: "progress", label: "Más completas" }, { code: "name", label: "Nombre" }]} />
        <VersionField />
      </FilterBar>
      {list.length === 0 ? <p className="text-sm text-muted-foreground">No tienes cartas de ninguna expansión con ese nombre.</p>
        : <div className="-mx-2 grid grid-cols-1 gap-y-1 lg:grid-cols-2 lg:gap-x-4">{list.map((s) => <SetRow key={s.code} set={s} art />)}</div>}
    </>
  );
}

function MyCards({ dup }: { dup: boolean }) {
  const { items, setMap, prefs, refs } = useStore();
  const [f, setF] = useState({ ...memory.cards });
  const [open, setOpen] = useState<Card | null>(null);
  const upd = (p: Partial<typeof EMPTY>) => { Object.assign(memory.cards, p); setF({ ...memory.cards }); };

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
      if (text && !normalize(`${c.name} ${c.name_es ?? ""}`).includes(text)) continue;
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
    return [...m.values()].filter((r) => !dup || r.copies > 1).sort(by[f.sort]);
  }, [items, f, dup, prefs.language, setMap, refs]);

  const map = useMemo(() => new Map(rows.map((r) => [r.card.id, r])), [rows]);
  const spare = rows.reduce((n, r) => n + r.copies - 1, 0);
  const sorted = f.sort !== EMPTY.sort || f.dir !== EMPTY.dir;
  const active = [f.set, f.colors.length, f.rarities.length, f.finish, f.lang, sorted].filter(Boolean).length;
  const reset = () => upd({ ...EMPTY, q: f.q });
  return (
    <>
      <FilterBar q={f.q} onQ={(q) => upd({ q })} label={dup ? "Buscar en tus repetidas" : "Buscar en tus cartas"} active={active} result={`Ver ${plural(rows.length, "carta", "cartas")}`} onReset={reset}>
        <SortField options={MY_SORTS} sort={f.sort} dir={f.dir} onSort={(sort, dir) => upd({ sort, dir })} />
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
        {dup && <p className="text-sm text-muted-foreground">{plural(rows.length, "carta repetida", "cartas repetidas")}, {plural(spare, "copia", "copias")} de sobra.</p>}
        {dup && <CopiesToggle />}
        {dup && prefs.copies === "single" ? <SingleList items={rows.flatMap((r) => r.lines)} onOpen={setOpen} />
          : <CardList cards={rows.map((r) => r.card)} copies={(id) => map.get(id)?.copies ?? 0} priceOf={(c) => map.get(c.id)?.value ?? null} onOpen={setOpen} showSet />}
      </>}
      {open && <CardPanel card={open} onClose={() => setOpen(null)} />}
    </>
  );
}
