import { useMemo, useState } from "react";
import { useStore } from "../lib/store";
import { groupOf, normalize, num, SET_GROUPS, type SetGroup } from "../lib/cards";
import { EmptyState, IconExpansions } from "../components/ui";
import { SetTile } from "../components/SetTile";
import { VersionToggle } from "../components/VersionToggle";

// Se conservan al entrar en una expansión y volver.
const memory: { q: string; group: SetGroup | "all"; sort: string; started: boolean } = { q: "", group: "main", sort: "date", started: false };

export function ExpansionsView() {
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
    <div className="view-stack">
      <div className="page-header">
        <div><h1>Expansiones</h1><p>{num(shown.length)} de {num(sets.length)}</p></div>
        <VersionToggle />
      </div>
      <div className="filters">
        <input type="search" placeholder="Buscar por nombre o código" aria-label="Buscar expansión" value={f.q} onChange={(e) => upd({ q: e.target.value })} />
        <select aria-label="Ordenar" value={f.sort} onChange={(e) => upd({ sort: e.target.value })}>
          <option value="date">Más recientes</option><option value="name">Nombre</option><option value="progress">Más completas</option>
        </select>
        <label className="check"><input type="checkbox" checked={f.started} onChange={(e) => upd({ started: e.target.checked })} /> Solo empezadas</label>
      </div>
      {!f.q && (
        <div className="tab-strip scroll" role="group" aria-label="Tipo de expansión">
          {SET_GROUPS.map((g) => <button type="button" key={g.id} className={`tab-chip ${f.group === g.id ? "active" : ""}`} aria-pressed={f.group === g.id} onClick={() => upd({ group: g.id })}>{g.label}</button>)}
        </div>
      )}
      {shown.length === 0 && <EmptyState icon={<IconExpansions size={19} />} title="No hay expansiones aquí" description={f.started ? "Añade alguna carta y su expansión aparecerá en esta lista." : "Prueba con otro nombre u otro tipo."} />}
      {years.map(([year, list]) => (
        <section key={year}>
          {year && <h2 className="year">{year}</h2>}
          <div className="sets-grid">{list.map((s) => <SetTile key={s.code} set={s} />)}</div>
        </section>
      ))}
    </div>
  );
}
