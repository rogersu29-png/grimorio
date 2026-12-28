import { useMemo, useState } from "react";
import { ChevronRight, Layers } from "lucide-react";
import type { Card } from "../lib/api";
import { useStore } from "../lib/store";
import { copiesOf, displayName, eur, finishLabel, groupOf, itemValue, langLabel, normalize, num, plural, RARITY_ORDER } from "../lib/cards";
import { CARD_COLORS, RARITY_LABEL_MAP } from "../lib/mtg";
import { FilterBar, VersionField, ViewField } from "../components/FilterBar";
import { CardList } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { SetRow } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { Empty } from "../components/ui/display";
import { Segmented, SelectField } from "../components/ui/fields";

export type CollectionTab = "expansiones" | "cartas" | "repetidas";
const EMPTY = { q: "", set: "", rarity: "", color: "", finish: "", lang: "", sort: "recent" };
// Se conservan al entrar en una expansión y volver.
const memory = { cards: { ...EMPTY }, sets: { q: "", sort: "recent" } };

export function CollectionView({ tab }: { tab: CollectionTab }) {
  const { items, sets, progress, byCard } = useStore();
  const value = [...progress.values()].reduce((n, p) => n + p.value, 0);
  const latest = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return sets.filter((s) => groupOf(s) === "main" && s.total > 40 && s.released_at && s.released_at <= today).slice(0, 5);
  }, [sets]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <h1>Colección</h1>
        <Empty icon={<Layers size={32} strokeWidth={1.5} />} title="Aún no has añadido cartas" text="Abre una expansión y pulsa + en cada carta que tengas. También puedes buscarlas por su nombre.">
          <Button asChild><a href="#/expansiones">Ver expansiones</a></Button><Button asChild variant="outline"><a href="#/buscar">Buscar una carta</a></Button>
        </Empty>
        <section><h2 className="mb-2">Últimas expansiones</h2><div className="-mx-2 grid grid-cols-1 md:grid-cols-2 md:gap-x-4">{latest.map((s) => <SetRow key={s.code} set={s} />)}</div></section>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <h1>Colección</h1>
      <a href="#/coleccion/valor" className="worth flex items-center justify-between gap-4 rounded-xl border bg-card p-4 transition-colors hover:border-input active:bg-muted">
        <span><strong className="block text-3xl leading-9 font-semibold">{eur(value)}</strong><span className="text-sm text-muted-foreground">{num(copiesOf(items))} copias de {num(byCard.size)} cartas distintas</span></span>
        <span className="flex items-center gap-1 text-sm text-muted-foreground"><span className="hidden sm:inline">Ver evolución</span><ChevronRight size={20} strokeWidth={1.75} /></span>
      </a>
      <Segmented label="Qué ver" value={tab} onValue={(t) => { window.location.hash = t === "expansiones" ? "#/coleccion" : `#/coleccion/${t}`; }}
        options={[{ id: "expansiones", label: "Expansiones" }, { id: "cartas", label: "Cartas" }, { id: "repetidas", label: "Repetidas" }]} />
      {tab === "expansiones" ? <MySets /> : <MyCards dup={tab === "repetidas"} />}
    </div>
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
  const { items, setMap, prefs } = useStore();
  const [f, setF] = useState({ ...memory.cards });
  const [open, setOpen] = useState<Card | null>(null);
  const upd = (p: Partial<typeof EMPTY>) => { Object.assign(memory.cards, p); setF({ ...memory.cards }); };

  const mySets = useMemo(() => [...new Set(items.map((i) => i.card.set_code))].map((c) => ({ code: c, label: setMap.get(c)?.name ?? c })).sort((a, b) => a.label.localeCompare(b.label)), [items, setMap]);
  const langs = useMemo(() => [...new Set(items.map((i) => i.language))], [items]);
  const rows = useMemo(() => {
    const text = normalize(f.q);
    const m = new Map<string, { card: Card; copies: number; value: number; last: string }>();
    for (const i of items) {
      const c = i.card;
      if (f.set && c.set_code !== f.set) continue;
      if (f.rarity && c.rarity !== f.rarity) continue;
      if (f.finish && i.finish !== f.finish) continue;
      if (f.lang && i.language !== f.lang) continue;
      if (f.color === "C" ? c.colors.length > 0 : f.color === "M" ? c.colors.length < 2 : f.color && !c.colors.includes(f.color)) continue;
      if (text && !normalize(`${c.name} ${c.name_es ?? ""}`).includes(text)) continue;
      const r = m.get(c.id) ?? { card: c, copies: 0, value: 0, last: "" };
      r.copies += i.quantity;
      r.value += itemValue(i);
      if (i.created_at > r.last) r.last = i.created_at;
      m.set(c.id, r);
    }
    const by: Record<string, (a: Row, b: Row) => number> = {
      recent: (a, b) => b.last.localeCompare(a.last),
      value: (a, b) => b.value - a.value,
      name: (a, b) => displayName(a.card, prefs.language).localeCompare(displayName(b.card, prefs.language), "es"),
      set: (a, b) => (setMap.get(b.card.set_code)?.released_at ?? "").localeCompare(setMap.get(a.card.set_code)?.released_at ?? "") || a.card.set_code.localeCompare(b.card.set_code) || a.card.sort_key.localeCompare(b.card.sort_key)
    };
    type Row = { card: Card; copies: number; value: number; last: string };
    return [...m.values()].filter((r) => !dup || r.copies > 1).sort(by[f.sort]);
  }, [items, f, dup, prefs.language, setMap]);

  const map = useMemo(() => new Map(rows.map((r) => [r.card.id, r])), [rows]);
  const spare = rows.reduce((n, r) => n + r.copies - 1, 0);
  const active = [f.set, f.rarity, f.color, f.finish, f.lang, f.sort !== "recent"].filter(Boolean).length;
  const reset = () => upd({ ...EMPTY, q: f.q });
  return (
    <>
      <FilterBar q={f.q} onQ={(q) => upd({ q })} label={dup ? "Buscar en tus repetidas" : "Buscar en tus cartas"} active={active} result={`Ver ${plural(rows.length, "carta", "cartas")}`} onReset={reset}>
        <SelectField label="Ordenar por" value={f.sort} onValue={(sort) => upd({ sort })} options={[{ code: "recent", label: "Últimas añadidas" }, { code: "value", label: "Más valor" }, { code: "name", label: "Nombre" }, { code: "set", label: "Expansión" }]} />
        <SelectField label="Expansión" value={f.set} onValue={(set) => upd({ set })} options={[{ code: "", label: "Todas" }, ...mySets]} />
        <SelectField label="Color" value={f.color} onValue={(color) => upd({ color })} options={[{ code: "", label: "Todos" }, ...CARD_COLORS]} />
        <SelectField label="Rareza" value={f.rarity} onValue={(rarity) => upd({ rarity })} options={[{ code: "", label: "Todas" }, ...RARITY_ORDER.map((r) => ({ code: r, label: RARITY_LABEL_MAP[r] }))]} />
        <SelectField label="Acabado" value={f.finish} onValue={(finish) => upd({ finish })} options={[{ code: "", label: "Todos" }, ...["nonfoil", "foil", "etched"].map((x) => ({ code: x, label: finishLabel(x) }))]} />
        <SelectField label="Idioma" value={f.lang} onValue={(lang) => upd({ lang })} options={[{ code: "", label: "Todos" }, ...langs.map((l) => ({ code: l, label: langLabel(l) }))]} />
        <ViewField />
      </FilterBar>
      {rows.length === 0 ? (
        f.q || active - Number(f.sort !== "recent") > 0
          ? <Empty icon={<Layers size={32} strokeWidth={1.5} />} title="Ninguna carta coincide" text="Prueba con otro nombre o quita los filtros."><Button variant="outline" onClick={() => upd(EMPTY)}>Quitar todo</Button></Empty>
          : <Empty icon={<Layers size={32} strokeWidth={1.5} />} title="No tienes repetidas" text="Cuando tengas más de una copia de una carta, aparecerá aquí." />
      ) : <>
        {dup && <p className="text-sm text-muted-foreground">{plural(rows.length, "carta repetida", "cartas repetidas")}, {plural(spare, "copia", "copias")} de sobra.</p>}
        <CardList cards={rows.map((r) => r.card)} copies={(id) => map.get(id)?.copies ?? 0} priceOf={(c) => map.get(c.id)?.value ?? null} onOpen={setOpen} showSet />
      </>}
      {open && <CardPanel card={open} onClose={() => setOpen(null)} />}
    </>
  );
}
