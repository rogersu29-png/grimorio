import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { Card, Finish, PricePoint } from "../lib/api";
import { eur, finishLabel, pricesLate, shortDate } from "../lib/cards";
import { PERIODS, changeSince, inPeriod, type Period, type Point } from "../lib/value";
import { useStore } from "../lib/store";
import { Percent } from "./Change";
import { HistoryChart } from "./HistoryChart";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/display";
import { Segmented } from "./ui/fields";

const SPANS = [["Día", 1], ["Semana", 7], ["Mes", 30], ["Año", 365]] as const;
const MTGJSON = 3;

/** Histórico de una impresión concreta en el acabado elegido. */
export function PriceHistory({ card, finish, history, market }: { card: Card; finish: Finish; history: PricePoint[] | null; market: string }) {
  const { sync } = useStore();
  const [period, setPeriod] = useState<Period>("90"), [list, setList] = useState(false);
  const key = finish === "nonfoil" ? "eur" : "foil";
  const points = useMemo<Point[]>(() => (history ?? []).flatMap((h) => (h[key] === null ? [] : [{ day: h.day, value: Number(h[key]), flow: 0, weekly: h.weekly }])), [history, key]);
  const link = <Button asChild variant="outline" className="flex-1"><a href={market} target="_blank" rel="noreferrer">Ver en Cardmarket<ExternalLink size={16} strokeWidth={1.75} /></a></Button>;
  if (!history) return <div className="flex flex-col gap-4" role="status" aria-label="Cargando el histórico"><Skeleton className="h-16" /><Skeleton className="h-11" /><Skeleton className="h-48" /></div>;
  if (points.length === 0) return <div className="flex flex-col gap-4"><p className="text-sm text-muted-foreground">Cardmarket no ha dado ningún precio de esta carta en {finishLabel(finish).toLowerCase()}.</p><div className="flex">{link}</div></div>;

  const shown = inPeriod(points, period).points, last = points[points.length - 1];
  const high = points.reduce((a, p) => (p.value > a.value ? p : a)), low = points.reduce((a, p) => (p.value < a.value ? p : a));
  const missing = finish === "nonfoil" ? card.eur_missing : card.foil_missing;
  const old = history.filter((h) => h.source === MTGJSON).pop();
  return (
    <div className="price-history flex flex-col gap-6">
      <ul className="grid grid-cols-4 gap-2 text-center">{SPANS.map(([name, days]) => {
        const m = changeSince(points, days);
        return <li key={name} className="flex min-w-0 flex-col gap-1 rounded-lg bg-(--glass) px-1 py-3"><span className="text-xs text-muted-foreground">{name}</span>{m ? <Percent value={m.pct} className="text-sm" /> : <span className="text-xs leading-5 text-muted-foreground">Sin datos</span>}</li>;
      })}</ul>
      <Segmented label="Periodo" value={period} onValue={setPeriod} options={PERIODS} />
      <HistoryChart points={shown} height={192} title={`Precio en ${finishLabel(finish).toLowerCase()}`} />
      {missing && <p className="text-sm text-muted-foreground">Cardmarket no da precio desde el {shortDate(missing)}. Este es el último que dio.</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm [&_dd]:text-right [&_dt]:text-muted-foreground">
        <dt>Máximo</dt><dd>{eur(high.value)}, {shortDate(high.day)}</dd>
        <dt>Mínimo</dt><dd>{eur(low.value)}, {shortDate(low.day)}</dd>
        <dt>Fuente</dt><dd>Cardmarket, tendencia</dd>
        <dt>Moneda</dt><dd>Euro</dd>
        <dt>Última lectura</dt><dd className={pricesLate(sync?.prices_day) ? "text-destructive" : undefined}>{shortDate(last.day)}{pricesLate(sync?.prices_day) && " (atrasada)"}</dd>
      </dl>
      <div className="flex gap-2"><Button variant="outline" className="flex-1" aria-expanded={list} onClick={() => setList(!list)}>{list ? "Ocultar registros" : "Ver cada registro"}</Button>{link}</div>
      {list && (
        <table className="records w-full text-sm [&_td]:py-2 [&_td:not(:first-child)]:text-right [&_th]:py-2 [&_th]:text-xs [&_th]:font-normal [&_th]:text-muted-foreground [&_th:not(:first-child)]:text-right">
          <thead><tr className="border-b text-left"><th scope="col">Día</th><th scope="col">Precio</th><th scope="col">Cambio</th></tr></thead>
          <tbody>{shown.map((p, i) => ({ p, a: shown[i - 1] })).reverse().map(({ p, a }) => <tr key={p.day} className="border-b last:border-0"><td>{shortDate(p.day)}</td><td className="font-medium">{eur(p.value)}</td><td>{a ? <Percent value={p.value / a.value - 1} className="text-xs" /> : null}</td></tr>)}</tbody>
        </table>
      )}
      <p className="text-xs text-muted-foreground">El precio es de esta impresión y este acabado, igual para todos los idiomas y estados.{old && ` Los registros hasta el ${shortDate(old.day)} vienen de MTGJSON, que guarda los de Cardmarket.`}</p>
    </div>
  );
}
