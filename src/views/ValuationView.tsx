import { useEffect, useMemo, useState } from "react";
import { fetchSnapshots, type Card, type Snapshot } from "../lib/api";
import { useStore } from "../lib/store";
import { displayName, eur, finishLabel, itemValue, num, priceFor } from "../lib/cards";
import { EmptyState, IconMarket } from "../components/ui";
import { LineChart } from "../components/LineChart";
import { SetSymbol } from "../components/SetTile";
import { CardModal } from "../components/CardModal";

export function ValuationView() {
  const { items, progress, setMap, prefs } = useStore();
  const [snaps, setSnaps] = useState<Snapshot[]>([]);
  const [open, setOpen] = useState<Card | null>(null);
  useEffect(() => void fetchSnapshots().then(setSnaps).catch(() => undefined), []);

  const total = items.reduce((n, i) => n + itemValue(i), 0);
  const unpriced = items.filter((i) => priceFor(i.card, i.finish) === null).reduce((n, i) => n + i.quantity, 0);
  const bought = items.filter((i) => i.purchase_price !== null);
  const paid = bought.reduce((n, i) => n + i.purchase_price! * i.quantity, 0);
  const boughtNow = bought.reduce((n, i) => n + itemValue(i), 0);
  const top = useMemo(() => [...items].filter((i) => itemValue(i) > 0).sort((a, b) => itemValue(b) - itemValue(a)).slice(0, 20), [items]);
  const bySet = useMemo(() => [...progress.entries()].sort((a, b) => b[1].value - a[1].value).slice(0, 12), [progress]);

  if (items.length === 0) return <div className="view-stack"><div className="page-header"><h1>Valoración</h1></div><EmptyState icon={<IconMarket size={19} />} title="Nada que valorar todavía" description="Cuando añadas cartas verás aquí cuánto valen y cómo cambia su precio." /></div>;
  return (
    <div className="view-stack">
      <div className="page-header"><div><h1>Valoración</h1><p>Precios orientativos de Cardmarket, sin distinguir idioma ni estado.</p></div></div>
      <div className="metric-strip">
        <div className="metric-cell"><span className="metric-label">Valor total</span><span className="metric-value gold">{eur(total)}</span></div>
        {paid > 0 && <div className="metric-cell"><span className="metric-label">Frente a lo pagado</span><span className={`metric-value ${boughtNow >= paid ? "emerald" : ""}`}>{boughtNow >= paid ? "+" : ""}{eur(boughtNow - paid)}</span><span className="metric-sub">solo cartas con precio de compra</span></div>}
        <div className="metric-cell"><span className="metric-label">Copias sin precio</span><span className="metric-value">{num(unpriced)}</span></div>
      </div>
      <section className="panel"><h2 className="panel-title">Evolución</h2><LineChart points={snaps.map((s) => ({ day: s.day, value: Number(s.total_eur) }))} title="Valor de la colección" /></section>
      <div className="split-grid">
        <section className="panel">
          <h2 className="panel-title">Las más valiosas</h2>
          <ul className="ledger-list">{top.map((i) => (
            <li key={i.id}><button type="button" className="ledger-row ledger-btn" onClick={() => setOpen(i.card)}>
              <span className="ledger-row-main"><SetSymbol set={setMap.get(i.card.set_code)} size={20} /><span className="ledger-text"><strong>{displayName(i.card, prefs.language)}</strong><small>{i.quantity} × {finishLabel(i.finish)} · {i.card.set_code.toUpperCase()} #{i.card.collector_number}</small></span></span>
              <span className="mono">{eur(itemValue(i))}</span></button></li>))}</ul>
        </section>
        <section className="panel">
          <h2 className="panel-title">Por expansión</h2>
          <ul className="ledger-list">{bySet.map(([code, p]) => (
            <li key={code}><a className="ledger-row ledger-btn" href={`#/expansiones/${code}`}><span className="ledger-row-main"><SetSymbol set={setMap.get(code)} size={20} /><span className="ledger-text"><strong>{setMap.get(code)?.name ?? code}</strong><small>{num(p.copies)} copias</small></span></span><span className="mono">{eur(p.value)}</span></a></li>))}</ul>
        </section>
      </div>
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
