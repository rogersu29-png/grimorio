import { useEffect, useMemo, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { fetchSnapshots, type Card, type Snapshot } from "../lib/api";
import { useStore } from "../lib/store";
import { displayName, eur, finishLabel, itemValue, num, priceFor, shortDate, totalVariation, variation } from "../lib/cards";
import { CardPanel } from "../components/CardPanel";
import { Change } from "../components/Change";
import { LineChart } from "../components/LineChart";
import { CardImage } from "../components/CardList";

const COLORS = [["W", "Blancas"], ["U", "Azules"], ["B", "Negras"], ["R", "Rojas"], ["G", "Verdes"], ["M", "Multicolor"], ["C", "Incoloras"]];

export function ValueView() {
  const { items, setMap, prefs, refs } = useStore();
  const [snaps, setSnaps] = useState<Snapshot[]>([]);
  const [open, setOpen] = useState<Card | null>(null);
  useEffect(() => void fetchSnapshots().then(setSnaps).catch(() => undefined), []);

  const total = items.reduce((n, i) => n + itemValue(i), 0);
  const moved = totalVariation(items, refs);
  const movers = useMemo(() => items.flatMap((i) => { const v = variation(i.card, i.finish, refs.get(i.card_id)); return v && Math.abs(v.now - v.prev) > 0.0049 ? [{ i, v, diff: (v.now - v.prev) * i.quantity }] : []; })
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 6), [items, refs]);
  const unpriced = items.filter((i) => priceFor(i.card, i.finish) === null).reduce((n, i) => n + i.quantity, 0);
  const bought = items.filter((i) => i.purchase_price !== null);
  const paid = bought.reduce((n, i) => n + i.purchase_price! * i.quantity, 0);
  const now = bought.reduce((n, i) => n + itemValue(i), 0);
  const top = useMemo(() => [...items].filter((i) => itemValue(i) > 0).sort((a, b) => itemValue(b) - itemValue(a)).slice(0, 10), [items]);
  const colors = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) {
      const c = i.card.colors, k = c.length > 1 ? "M" : c[0] ?? "C";
      m.set(k, (m.get(k) ?? 0) + i.quantity);
    }
    return COLORS.map(([id, label]) => ({ id, label, n: m.get(id) ?? 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  }, [items]);
  const most = Math.max(1, ...colors.map((c) => c.n));

  return (
    <div className="flex flex-col gap-8">
      <header>
        <a href="#/coleccion" className="-ml-2 inline-flex h-11 items-center gap-1 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted"><ChevronLeft size={20} strokeWidth={1.75} />Colección</a>
        <h1 className="mt-2 text-2xl">Valor de tu colección</h1>
        <p className="mt-1 text-4xl leading-12 font-semibold">{eur(total)}</p>
        <p className="moved text-sm text-muted-foreground">{moved ? <><Change v={moved} money className="text-sm" /> desde el {shortDate(moved.since)}, comparando las mismas cartas.</> : "El porcentaje aparecerá cuando tus cartas tengan un precio anterior con el que comparar."}</p>
        <p className="mt-2 max-w-prose text-sm text-muted-foreground">
          {paid > 0 && <>Las cartas con precio de compra te costaron {eur(paid)} y ahora valen {eur(now)}. </>}
          {unpriced > 0 && <>{num(unpriced)} {unpriced === 1 ? "copia no tiene precio y no cuenta" : "copias no tienen precio y no cuentan"}. </>}
          Precios orientativos de Cardmarket, sin distinguir idioma ni estado.
        </p>
      </header>
      <section className="flex flex-col gap-4"><h2>Evolución</h2><LineChart points={snaps.map((s) => ({ day: s.day, value: Number(s.total_eur) }))} title="Valor de la colección" /></section>
      {movers.length > 0 && <section className="movers flex flex-col gap-2">
        <h2>Lo que más ha cambiado</h2>
        <ul className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-8">{movers.map(({ i, v }) => (
          <li key={i.id} className="border-b"><button type="button" className="flex w-full items-center gap-4 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted" onClick={() => setOpen(i.card)}>
            <span className="w-10 shrink-0"><CardImage card={i.card} lang={prefs.language} size="small" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{displayName(i.card, prefs.language)}</span><span className="block truncate text-xs text-muted-foreground">{finishLabel(i.finish)}, {setMap.get(i.card.set_code)?.name}</span></span>
            <span className="flex shrink-0 flex-col items-end text-sm font-medium">{eur(v.now)}<Change v={v} /></span></button></li>))}</ul>
      </section>}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section className="flex flex-col gap-2">
          <h2>Las más valiosas</h2>
          <ul>{top.map((i) => (
            <li key={i.id} className="border-b last:border-0"><button type="button" className="flex w-full items-center gap-4 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted" onClick={() => setOpen(i.card)}>
              <span className="w-10 shrink-0"><CardImage card={i.card} lang={prefs.language} size="small" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{displayName(i.card, prefs.language)}</span><span className="block truncate text-xs text-muted-foreground">{i.quantity > 1 ? `${i.quantity} copias, ` : ""}{finishLabel(i.finish).toLowerCase()}, {setMap.get(i.card.set_code)?.name}</span></span>
              <span className="shrink-0 text-sm font-medium">{eur(itemValue(i))}</span></button></li>))}</ul>
        </section>
        <section className="flex flex-col gap-4">
          <h2>Copias por color</h2>
          <ul className="colors flex flex-col gap-4 text-sm">{colors.map((c) => (
            <li key={c.id} className="grid grid-cols-[6rem_minmax(0,1fr)_3rem] items-center gap-4"><span className="text-muted-foreground">{c.label}</span>
              <span className="h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full" style={{ width: `${(c.n / most) * 100}%`, background: `var(--ink-${c.id.toLowerCase()})` }} /></span><span className="text-right font-medium">{num(c.n)}</span></li>))}</ul>
        </section>
      </div>
      {open && <CardPanel card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
