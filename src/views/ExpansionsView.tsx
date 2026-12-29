import { useMemo, useState } from "react";
import { LibraryBig } from "lucide-react";
import { useStore } from "../lib/store";
import { groupOf, normalize, num, plural, SET_GROUPS, type SetGroup } from "../lib/cards";
import { FilterBar, VersionField } from "../components/FilterBar";
import { SetRow } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { Empty } from "../components/ui/display";
import { Chips, SelectField, SwitchField } from "../components/ui/fields";

// Se conservan al entrar en una expansión y volver.
const memory: { q: string; group: SetGroup | "all"; sort: string; started: boolean } = { q: "", group: "main", sort: "date", started: false };

export function ExpansionsView({ inside }: { inside?: boolean }) {
  const { sets, progress, prefs } = useStore();
  const [f, setF] = useState({ ...memory });
  const upd = (p: Partial<typeof memory>) => { Object.assign(memory, p); setF({ ...memory }); };

  const shown = useMemo(() => {
    const q = normalize(f.q);
    const pct = (code: string, base: number, total: number) => {
      const p = progress.get(code);
      return prefs.baseOnly ? (p?.ownedBase ?? 0) / (base || 1) : (p?.owned ?? 0) / (total || 1);
    };
    const list = sets.filter((s) =>
      (q ? normalize(s.name).includes(q) || s.code === q : f.group === "all" || groupOf(s) === f.group) &&
      (!f.started || progress.has(s.code)));
    if (f.sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (f.sort === "progress") list.sort((a, b) => pct(b.code, b.total_base, b.total) - pct(a.code, a.total_base, a.total));
    return list;
  }, [sets, progress, prefs.baseOnly, f]);

  const mine = useMemo(() => sets.filter((s) => progress.has(s.code)), [sets, progress]);
  const years = useMemo(() => {
    if (f.sort !== "date") return [["", shown] as const];
    const m = new Map<string, typeof shown>();
    for (const s of shown) {
      const y = s.released_at?.slice(0, 4) ?? "Sin fecha";
      m.set(y, [...(m.get(y) ?? []), s]);
    }
    return [...m.entries()];
  }, [shown, f.sort]);

  return (
    <div className="flex flex-col gap-6">
      {!inside && <h1>Expansiones</h1>}
      <FilterBar q={f.q} onQ={(q) => upd({ q })} label="Buscar expansión" active={Number(f.started) + Number(f.sort !== "date")} result={`Ver ${plural(shown.length, "expansión", "expansiones")}`} onReset={() => upd({ sort: "date", started: false })}>
        <SelectField label="Ordenar por" value={f.sort} onValue={(sort) => upd({ sort })} options={[{ code: "date", label: "Más recientes" }, { code: "name", label: "Nombre" }, { code: "progress", label: "Más completas" }]} />
        <SwitchField label="Solo las que he empezado" checked={f.started} onChecked={(started) => upd({ started })} />
        <VersionField />
      </FilterBar>
      {inside && !f.q && !f.started && mine.length > 0 && <section className="started flex flex-col gap-1">
        <div className="flex min-h-11 items-center justify-between"><h2>Las que has empezado</h2>{mine.length > 4 && <Button variant="link" size="inline" onClick={() => upd({ started: true })}>Ver las {num(mine.length)}</Button>}</div>
        <div className="-mx-2 grid grid-cols-1 gap-y-1 lg:grid-cols-2 lg:gap-x-4">{mine.slice(0, 4).map((s) => <SetRow key={s.code} set={s} art />)}</div></section>}
      {inside && !f.q && <h2 className="-mb-3">{f.started ? "Las que has empezado" : "Todas las expansiones"}</h2>}
      {!f.q && <Chips label="Tipo de expansión" value={f.group} onValue={(group) => upd({ group })} options={SET_GROUPS} />}
      {shown.length === 0 && <Empty icon={<LibraryBig size={32} strokeWidth={1.5} />} title="No hay expansiones aquí" text={f.started ? "Añade alguna carta y su expansión aparecerá en esta lista." : "Prueba con otro nombre u otro tipo."} />}
      {years.map(([year, list]) => (
        <section key={year}>
          {year && <h2 className="mt-2 mb-1 text-muted-foreground">{year}</h2>}
          <div className="-mx-2 grid grid-cols-1 gap-y-1 lg:grid-cols-2 lg:gap-x-4 xl:grid-cols-3">{list.map((s) => <SetRow key={s.code} set={s} />)}</div>
        </section>
      ))}
    </div>
  );
}
