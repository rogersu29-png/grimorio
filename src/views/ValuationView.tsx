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

  if (items.length === 0) return <div className="stack"><div className="page-header"><h1>Valoración</h1></div><EmptyState icon={<IconMarket size={19} />} title="Nada que valorar todavía" description="Cuando añadas cartas verás aquí cuánto valen y cómo cambia su precio." /></div>;
  return (
    <div className="stack">
      <div className="page-header"><div><h1>Valoración</h1><p className="quiet">Precios orientativos de Cardmarket, sin distinguir idioma ni estado.</p></div></div>
      <p className="worth">{eur(total)}</p>
      <p className="tally">
        {paid > 0 && <>Las cartas con precio de compra te costaron {eur(paid)} y ahora valen <b>{eur(boughtNow)}</b>. </>}
        {unpriced > 0 && <>{num(unpriced)} {unpriced === 1 ? "copia no tiene" : "copias no tienen"} precio publicado y no {unpriced === 1 ? "cuenta" : "cuentan"} en el total.</>}
      </p>
      <section className="panel"><h2>Evolución</h2><LineChart points={snaps.map((s) => ({ day: s.day, value: Number(s.total_eur) }))} title="Valor de la colección" /></section>
      <div className="split">
        <section className="panel">
          <h2>Las más valiosas</h2>
          <ul className="ledger">{top.map((i) => (
            <li key={i.id}><button type="button" className="ledger-item" onClick={() => setOpen(i.card)}>
              <SetSymbol set={setMap.get(i.card.set_code)} size={26} pct={100} /><span className="row-text"><strong>{displayName(i.card, prefs.language)}</strong><span>{i.quantity} × {finishLabel(i.finish)}, {setMap.get(i.card.set_code)?.name}</span></span>
              <span className="row-price">{eur(itemValue(i))}</span></button></li>))}</ul>
        </section>
        <section className="panel">
          <h2>Por expansión</h2>
          <ul className="ledger">{bySet.map(([code, p]) => (
            <li key={code}><a className="ledger-item" href={`#/expansiones/${code}`}><SetSymbol set={setMap.get(code)} size={26} pct={100} /><span className="row-text"><strong>{setMap.get(code)?.name ?? code}</strong><span>{num(p.copies)} copias</span></span><span className="row-price">{eur(p.value)}</span></a></li>))}</ul>
        </section>
      </div>
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
