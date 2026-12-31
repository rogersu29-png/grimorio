import { useEffect, useMemo, useState } from "react";
import { LibraryBig } from "lucide-react";
import type { Card, MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { useMore } from "../lib/more";
import { useCardSearch } from "../lib/search";
import { fit } from "../lib/find";
import { setMatches } from "../lib/setNames";
import { copiesOf, groupOf, normalize, num, plural, SET_GROUPS, type SetGroup } from "../lib/cards";
import { CardList } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { FilterBar, VersionField } from "../components/FilterBar";
import { SetRow, SetShield } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { CardsSkeleton, Empty, Notice } from "../components/ui/display";
import { Chips, SelectField, SwitchField } from "../components/ui/fields";

// Se conservan al entrar en una expansión y volver.
const START = { q: "", every: false, group: "main" as SetGroup | "all", sort: "date", started: false, mine: "recent", rows: 60 };
const memory = { ...START };
/** Cuántas de las empezadas salen arriba, en una fila que se desliza. Todas, al pedirlas. */
const TOP = 12;
const SHIELDS = "grid grid-cols-3 gap-x-3 gap-y-7 pt-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-9";
/** Al buscar, cuántas expansiones salen antes de las cartas. El resto, al pedirlas. */
const FIRST = 4;
const SORTS = [{ code: "date", label: "Más recientes" }, { code: "name", label: "Nombre" }, { code: "progress", label: "Más completas" }];
const MY_SORTS = [{ code: "recent", label: "Última que has tocado" }, { code: "value", label: "Más valor" }, { code: "progress", label: "Más completas" }, { code: "name", label: "Nombre" }];

/** Todas las expansiones, con las que has empezado delante. «onSearch» avisa de si se está buscando. */
export function ExpansionsView({ onSearch }: { onSearch?: (on: boolean) => void }) {
  const { sets, items, progress, prefs } = useStore();
  const [f, setF] = useState({ ...memory });
  // Al cambiar lo que se pide, la lista vuelve a empezar corta.
  const upd = (p: Partial<typeof memory>) => { Object.assign(memory, { rows: START.rows }, p); setF({ ...memory }); };
  const searching = f.q.trim() !== "";
  useEffect(() => onSearch?.(searching), [searching]);
  const by = useMemo(() => {
    const last = new Map<string, string>();
    for (const i of items) if (i.created_at > (last.get(i.card.set_code) ?? "")) last.set(i.card.set_code, i.created_at);
    const pct = (s: MtgSet) => { const p = progress.get(s.code); return prefs.baseOnly ? (p?.ownedBase ?? 0) / (s.total_base || 1) : (p?.owned ?? 0) / (s.total || 1); };
    return {
      recent: (a, b) => (last.get(b.code) ?? "").localeCompare(last.get(a.code) ?? ""),
      value: (a, b) => (progress.get(b.code)?.value ?? 0) - (progress.get(a.code)?.value ?? 0),
      progress: (a, b) => pct(b) - pct(a),
      name: (a, b) => a.name.localeCompare(b.name, "es")
    } as Record<string, (a: MtgSet, b: MtgSet) => number>;
  }, [items, progress, prefs.baseOnly]);

  const sort = f.started ? f.mine : f.sort;
  const shown = useMemo(() => {
    const q = normalize(f.q);
    const list = sets.filter((s) => (q ? setMatches(s, q) : f.started || f.group === "all" || groupOf(s) === f.group) && (!f.started || progress.has(s.code)));
    return sort === "date" ? list : list.sort(by[sort]);
  }, [sets, progress, f, sort, by]);
  const mine = useMemo(() => sets.filter((s) => progress.has(s.code)).sort(by.recent), [sets, progress, by]);
  const years = useMemo(() => {
    const some = shown.slice(0, f.rows);
    if (sort !== "date") return [["", some] as const];
    const m = new Map<string, typeof shown>();
    for (const s of some) {
      const y = s.released_at?.slice(0, 4) ?? "Sin fecha", l = m.get(y);
      if (l) l.push(s); else m.set(y, [s]);
    }
    return [...m.entries()];
  }, [shown, sort, f.rows]);
  const more = shown.length > f.rows, end = useMore(more, () => upd({ rows: memory.rows + 48 }));

  return (
    <div className="flex flex-col gap-6">
      <FilterBar q={f.q} onQ={(q) => upd({ q, every: false })} label="Expansión o carta" active={Number(f.started) + Number(f.started ? f.mine !== START.mine : f.sort !== START.sort)} result={`Ver ${plural(shown.length, "expansión", "expansiones")}`} onReset={() => upd({ sort: START.sort, mine: START.mine, started: false })}>
        <SwitchField label="Solo las que he empezado" checked={f.started} onChecked={(started) => upd({ started })} />
        <SelectField label="Ordenar por" value={sort} onValue={(v) => upd(f.started ? { mine: v } : { sort: v })} options={f.started ? MY_SORTS : SORTS} />
        <VersionField />
      </FilterBar>
      {!f.q && (f.started
        ? <div className="-mb-2 flex min-h-11 items-center justify-between gap-4"><h2 className="section">Las que has empezado</h2><Button variant="link" size="inline" onClick={() => upd({ started: false })}>Ver todas</Button></div>
        : <>
          {mine.length > 0 && <section className="started flex flex-col gap-1">
            <div className="flex min-h-11 items-center justify-between gap-4"><h2 className="section">Las que has empezado</h2>{mine.length > TOP && <Button variant="link" size="inline" onClick={() => upd({ started: true })}>Ver las {num(mine.length)}</Button>}</div>
            <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-3 pb-1 [scrollbar-width:none] md:-mx-1 md:scroll-px-1 md:px-1">{mine.slice(0, TOP).map((s) => <li key={s.code} className="w-29 shrink-0 snap-start"><SetShield set={s} /></li>)}</ul></section>}
          {mine.length > 0 && <h2 className="section mt-2 -mb-1">Todas las expansiones</h2>}
          <Chips label="Tipo de expansión" value={f.group} onValue={(group) => upd({ group })} options={SET_GROUPS} />
        </>)}
      {f.q.trim() ? <Found q={f.q.trim()} sets={shown} every={f.every} onEvery={() => upd({ every: true })} /> : <>
      {shown.length === 0 && <Empty icon={<LibraryBig size={32} strokeWidth={1.5} />} title="No hay expansiones aquí" text={f.started ? "Añade alguna carta y su expansión aparecerá en esta lista." : "Prueba con otro tipo."} />}
      {years.map(([year, list]) => (
        <section key={year}>
          {year && <h2 className="mt-2 mb-1 text-muted-foreground">{year}</h2>}
          {f.started ? <div className={SHIELDS}>{list.map((s) => <SetShield key={s.code} set={s} />)}</div>
            : <div className="-mx-2 grid grid-cols-1 gap-y-1 lg:grid-cols-2 lg:gap-x-4 xl:grid-cols-3 2xl:grid-cols-4">{list.map((s) => <SetRow key={s.code} set={s} />)}</div>}
        </section>
      ))}
      {more && <div ref={end} aria-hidden="true" />}</>}
    </div>
  );
}

/** Lo que se busca puede ser una expansión o una carta: cada cosa sale en su bloque. */
function Found({ q, sets, every, onEvery }: { q: string; sets: MtgSet[]; every: boolean; onEvery: () => void }) {
  const { byCard, setMap, prefs } = useStore(), { cards, busy, error } = useCardSearch(q), [open, setOpen] = useState<Card | null>(null);
  const copies = (id: string) => copiesOf(byCard.get(id));
  // Primero las que mejor encajan con lo escrito; entre iguales, las que se tienen y las más nuevas.
  const list = useMemo(() => {
    const word = normalize(q), date = (c: Card) => setMap.get(c.set_code)?.released_at ?? "", rank = new Map((cards ?? []).map((c) => { const n = fit(c, word); return [c.id, n < 0 ? 4 : n]; }));
    return [...(cards ?? [])].sort((a, b) => rank.get(a.id)! - rank.get(b.id)! || Number(copies(b.id) > 0) - Number(copies(a.id) > 0) || date(b).localeCompare(date(a)) || a.sort_key.localeCompare(b.sort_key));
  }, [cards, q, byCard, setMap]);
  // Delante, las que se llaman así o tienen una palabra que empieza por lo escrito; entre ellas, la expansión antes que sus fichas y promos.
  const near = useMemo(() => { const word = normalize(q), rank = (s: MtgSet) => { const names = [s.name, s.name_en ?? ""].map(normalize); return s.code === word || names.some((n) => n.startsWith(word)) ? 0 : names.some((n) => n.includes(` ${word}`)) ? 1 : 2; }; const side = (s: MtgSet) => Number(groupOf(s) !== "main"); return [...sets].sort((a, b) => rank(a) - rank(b) || side(a) - side(b)); }, [sets, q]);
  if (!sets.length && !list.length && !busy && !error) return <Empty icon={<LibraryBig size={32} strokeWidth={1.5} />} title="No hay nada con ese nombre" text="Escribe el nombre de una expansión o de una carta, en español o en inglés." />;
  return (
    <>
      {sets.length > 0 && <section className="found-sets flex flex-col gap-1">
        <div className="flex min-h-11 items-center justify-between gap-4"><h2 className="section">Expansiones</h2>{!every && sets.length > FIRST && <Button variant="link" size="inline" onClick={onEvery}>Ver las {num(sets.length)}</Button>}</div>
        <div className="-mx-2 grid grid-cols-1 gap-y-1 lg:grid-cols-2 lg:gap-x-4 xl:grid-cols-3 2xl:grid-cols-4">{(every ? near : near.slice(0, FIRST)).map((s) => <SetRow key={s.code} set={s} />)}</div></section>}
      {(list.length > 0 || busy || error) && <section className="found-cards flex flex-col gap-4" aria-busy={busy}>
        <div className="flex min-h-11 items-center justify-between gap-4"><h2 className="section">Cartas</h2>{list.length > 0 && <p className="text-sm text-muted-foreground" role="status">{plural(list.length, "versión", "versiones")}</p>}</div>
        {error && <Notice>{error}</Notice>}
        {list.length > 0 ? <CardList key={q} cards={list} copies={copies} onOpen={setOpen} showSet lit /> : busy && <CardsSkeleton size={prefs.cardSize} />}
      </section>}
      {open && <CardPanel card={open} list={list.map((card) => ({ card }))} onClose={() => setOpen(null)} />}
    </>
  );
}
