import { useMemo, useState } from "react";
import type { Card } from "../lib/api";
import { useStore } from "../lib/store";
import { displayName, eur, finishLabel, itemValue, langLabel, normalize, num, RARITY_ORDER } from "../lib/cards";
import { CARD_COLORS, RARITY_LABEL_MAP } from "../lib/mtg";
import { EmptyState, IconCollection } from "../components/ui";
import { FilterButton, ViewToggle } from "../components/Toggles";
import { CardList } from "../components/CardTile";
import { CardModal } from "../components/CardModal";

const EMPTY = { q: "", set: "", rarity: "", color: "", finish: "", lang: "", dup: false, sort: "recent" };

export function CollectionView() {
  const { items, setMap, prefs } = useStore();
  const [f, setF] = useState(EMPTY);
  const [open, setOpen] = useState<Card | null>(null);
  const [filters, setFilters] = useState(false);
  const upd = (p: Partial<typeof EMPTY>) => setF((o) => ({ ...o, ...p }));

  const mySets = useMemo(() => [...new Set(items.map((i) => i.card.set_code))].map((c) => ({ code: c, name: setMap.get(c)?.name ?? c })).sort((a, b) => a.name.localeCompare(b.name)), [items, setMap]);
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
    const list = [...m.values()].filter((r) => !f.dup || r.copies > 1);
    const by: Record<string, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      recent: (a, b) => b.last.localeCompare(a.last),
      value: (a, b) => b.value - a.value,
      name: (a, b) => displayName(a.card, prefs.language).localeCompare(displayName(b.card, prefs.language), "es"),
      set: (a, b) => (setMap.get(b.card.set_code)?.released_at ?? "").localeCompare(setMap.get(a.card.set_code)?.released_at ?? "") || a.card.set_code.localeCompare(b.card.set_code) || a.card.sort_key.localeCompare(b.card.sort_key)
    };
    return list.sort(by[f.sort]);
  }, [items, f, prefs.language, setMap]);

  const map = useMemo(() => new Map(rows.map((r) => [r.card.id, r])), [rows]);
  const copies = rows.reduce((n, r) => n + r.copies, 0);
  const value = rows.reduce((n, r) => n + r.value, 0);

  if (items.length === 0) {
    return (
      <div className="stack">
        <div className="page-header"><h1>Mi colección</h1></div>
        <EmptyState icon={<IconCollection size={19} />} title="Aún no tienes cartas" description="Entra en una expansión y pulsa + en las cartas que tengas, o búscalas por nombre."
          action={<div className="actions"><a className="btn primary" href="#/expansiones">Ver expansiones</a><a className="btn" href="#/buscar">Buscar cartas</a></div>} />
      </div>
    );
  }
  return (
    <div className="stack">
      <div className="page-header">
        <div><h1>Mi colección</h1><p className="quiet">{num(copies)} copias de {num(rows.length)} cartas distintas, {eur(value)}</p></div>
        <ViewToggle />
      </div>
      <div className="toolbar">
        <input type="search" placeholder="Buscar en mi colección" aria-label="Buscar en mi colección" value={f.q} onChange={(e) => upd({ q: e.target.value })} />
        <FilterButton open={filters} active={[f.set, f.rarity, f.color, f.finish, f.lang, f.dup, f.sort !== "recent"].filter(Boolean).length} onClick={() => setFilters(!filters)} />
      </div>
      {filters && <div className="filters">
        <select aria-label="Expansión" value={f.set} onChange={(e) => upd({ set: e.target.value })}><option value="">Toda expansión</option>{mySets.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
        <select aria-label="Color" value={f.color} onChange={(e) => upd({ color: e.target.value })}><option value="">Todo color</option>{CARD_COLORS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select>
        <select aria-label="Rareza" value={f.rarity} onChange={(e) => upd({ rarity: e.target.value })}><option value="">Toda rareza</option>{RARITY_ORDER.map((r) => <option key={r} value={r}>{RARITY_LABEL_MAP[r]}</option>)}</select>
        <select aria-label="Acabado" value={f.finish} onChange={(e) => upd({ finish: e.target.value })}><option value="">Todo acabado</option>{["nonfoil", "foil", "etched"].map((x) => <option key={x} value={x}>{finishLabel(x)}</option>)}</select>
        <select aria-label="Idioma" value={f.lang} onChange={(e) => upd({ lang: e.target.value })}><option value="">Todo idioma</option>{langs.map((l) => <option key={l} value={l}>{langLabel(l)}</option>)}</select>
        <select aria-label="Ordenar" value={f.sort} onChange={(e) => upd({ sort: e.target.value })}><option value="recent">Últimas añadidas</option><option value="value">Más valor</option><option value="name">Nombre</option><option value="set">Expansión</option></select>
        <label className="check"><input type="checkbox" checked={f.dup} onChange={(e) => upd({ dup: e.target.checked })} /> Solo repetidas</label>
      </div>}
      {rows.length === 0 && <p className="quiet">No hay cartas con estos filtros. <button type="button" className="link" onClick={() => setF(EMPTY)}>Quitar filtros</button></p>}
      <CardList cards={rows.map((r) => r.card)} copiesOf={(id) => map.get(id)?.copies ?? 0} priceOf={(c) => map.get(c.id)?.value ?? null} onOpen={setOpen} showSet />
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
