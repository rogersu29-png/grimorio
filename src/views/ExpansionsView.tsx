import { useMemo, useState } from "react";
import { LibraryBig } from "lucide-react";
import type { MtgSet } from "../lib/api";
import { useStore } from "../lib/store";
import { useMore } from "../lib/more";
import { setMatches } from "../lib/setNames";
import { groupOf, normalize, num, plural, SET_GROUPS, type SetGroup } from "../lib/cards";
import { FilterBar, VersionField } from "../components/FilterBar";
import { SetRow } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { Empty } from "../components/ui/display";
import { Chips, SelectField, SwitchField } from "../components/ui/fields";

// Se conservan al entrar en una expansión y volver.
const START = { q: "", group: "main" as SetGroup | "all", sort: "date", started: false, mine: "recent", rows: 60 };
const memory = { ...START };
/** Cuántas de las empezadas salen arriba. El resto, al pedirlas. */
const TOP = 4;
const SORTS = [{ code: "date", label: "Más recientes" }, { code: "name", label: "Nombre" }, { code: "progress", label: "Más completas" }];
const MY_SORTS = [{ code: "recent", label: "Última que has tocado" }, { code: "value", label: "Más valor" }, { code: "progress", label: "Más completas" }, { code: "name", label: "Nombre" }];

/** Todas las expansiones, con las que has empezado delante. */
export function ExpansionsView() {
  const { sets, items, progress, prefs } = useStore();
  const [f, setF] = useState({ ...memory });
  // Al cambiar lo que se pide, la lista vuelve a empezar corta.
  const upd = (p: Partial<typeof memory>) => { Object.assign(memory, { rows: START.rows }, p); setF({ ...memory }); };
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
  const more = shown.length > f.rows, end = useMore(more, () => upd({ rows: memory.rows + 120 }));

  return (
    <div className="flex flex-col gap-6">
      <FilterBar q={f.q} onQ={(q) => upd({ q })} label="Buscar expansión" active={Number(f.started) + Number(f.started ? f.mine !== START.mine : f.sort !== START.sort)} result={`Ver ${plural(shown.length, "expansión", "expansiones")}`} onReset={() => upd({ sort: START.sort, mine: START.mine, started: false })}>
        <SwitchField label="Solo las que he empezado" checked={f.started} onChecked={(started) => upd({ started })} />
        <SelectField label="Ordenar por" value={sort} onValue={(v) => upd(f.started ? { mine: v } : { sort: v })} options={f.started ? MY_SORTS : SORTS} />
        <VersionField />
      </FilterBar>
      {!f.q && (f.started
        ? <div className="-mb-2 flex min-h-11 items-center justify-between gap-4"><h2 className="section">Las que has empezado</h2><Button variant="link" size="inline" onClick={() => upd({ started: false })}>Ver todas</Button></div>
        : <>
          {mine.length > 0 && <section className="started flex flex-col gap-1">
            <div className="flex min-h-11 items-center justify-between gap-4"><h2 className="section">Las que has empezado</h2>{mine.length > TOP && <Button variant="link" size="inline" onClick={() => upd({ started: true })}>Ver las {num(mine.length)}</Button>}</div>
            <div className="-mx-2 grid grid-cols-1 gap-y-1 lg:grid-cols-2 lg:gap-x-4 2xl:grid-cols-4">{mine.slice(0, TOP).map((s) => <SetRow key={s.code} set={s} art />)}</div></section>}
          {mine.length > 0 && <h2 className="section mt-2 -mb-1">Todas las expansiones</h2>}
          <Chips label="Tipo de expansión" value={f.group} onValue={(group) => upd({ group })} options={SET_GROUPS} />
        </>)}
      {shown.length === 0 && <Empty icon={<LibraryBig size={32} strokeWidth={1.5} />} title="No hay expansiones aquí" text={f.started ? "Añade alguna carta y su expansión aparecerá en esta lista." : "Prueba con otro nombre u otro tipo."} />}
      {years.map(([year, list]) => (
        <section key={year}>
          {year && <h2 className="mt-2 mb-1 text-muted-foreground">{year}</h2>}
          <div className="-mx-2 grid grid-cols-1 gap-y-1 lg:grid-cols-2 lg:gap-x-4 xl:grid-cols-3 2xl:grid-cols-4">{list.map((s) => <SetRow key={s.code} set={s} art={f.started} />)}</div>
        </section>
      ))}
      {more && <div ref={end} aria-hidden="true" />}
    </div>
  );
}
