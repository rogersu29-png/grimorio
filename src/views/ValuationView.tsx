import { useEffect, useMemo, useState } from "react";
import { fetchSnapshots, type Card, type Snapshot } from "../lib/api";
import { useStore } from "../lib/store";
import { displayName, eur, finishLabel, itemValue, num, priceFor } from "../lib/cards";
import { EmptyState, IconForja } from "../components/ui";
import { LineChart } from "../components/LineChart";
import { SetSymbol } from "../components/SetTile";
import { RoomHeader } from "../components/RoomHeader";
import { CardModal } from "../components/CardModal";

const INKS = [
  { id: "W", label: "Blancas", ink: "sal" }, { id: "U", label: "Azules", ink: "marea" }, { id: "B", label: "Negras", ink: "sombra" },
  { id: "R", label: "Rojas", ink: "brasa" }, { id: "G", label: "Verdes", ink: "musgo" }, { id: "M", label: "Multicolor", ink: "oro" }, { id: "C", label: "Incoloras", ink: "piedra" }
];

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

  const colors = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) {
      const c = i.card.colors, k = c.length > 1 ? "M" : c[0] ?? "C";
      m.set(k, (m.get(k) ?? 0) + i.quantity);
    }
    return INKS.map((x) => ({ ...x, n: m.get(x.id) ?? 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  }, [items]);
  const most = Math.max(1, ...colors.map((c) => c.n));

  if (items.length === 0) return <div className="stack"><RoomHeader room="prices" /><EmptyState icon={<IconForja size={32} />} title="La Forja está fría" description="Cuando añadas cartas verás aquí cuánto valen y cómo cambia su precio." /></div>;
  return (
    <div className="stack">
      <RoomHeader room="prices" />
      <p className="worth">{eur(total)}</p>
      <p className="tally">
        {paid > 0 && <>Las cartas con precio de compra te costaron {eur(paid)} y ahora valen <b>{eur(boughtNow)}</b>. </>}
        {unpriced > 0 && <>{num(unpriced)} {unpriced === 1 ? "copia no tiene" : "copias no tienen"} precio publicado y no {unpriced === 1 ? "cuenta" : "cuentan"} en el total.</>}
        {" "}Precios orientativos de Cardmarket, sin distinguir idioma ni estado.
      </p>
      <section className="panel"><h2>Evolución</h2><LineChart points={snaps.map((s) => ({ day: s.day, value: Number(s.total_eur) }))} title="Valor de la colección" /></section>
      <section className="panel">
        <h2>De qué está hecha</h2>
        <ul className="inks">{colors.map((c) => (
          <li key={c.id}><span>{c.label}</span><span className="ink-track"><i className={c.ink} style={{ width: `${(c.n / most) * 100}%` }} /></span><b>{num(c.n)}</b></li>))}</ul>
      </section>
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
