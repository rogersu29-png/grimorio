import { useEffect, useMemo, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { errorText, fetchPriceRefs, type Card, type Finish, type PriceRef } from "../lib/api";
import { useStore } from "../lib/store";
import { copiesOf, dateTime, eur, finishLabel, itemValue, missingSince, num, percent, priceFor, pricesLate, shortDate, totalVariation, variation, type Variation } from "../lib/cards";
import { PERIODS, daysBetween, inPeriod, madridToday, moveOf, moveSince, periodBefore, periodOf, priceIndex, type Period } from "../lib/value";
import { CardImage } from "../components/CardList";
import { CardPanel } from "../components/CardPanel";
import { Change, Moves, Percent, money } from "../components/Change";
import { NumberedName } from "../components/Mana";
import { HistoryChart } from "../components/HistoryChart";
import { ValueRing } from "../components/ValueRing";
import { Skeleton } from "../components/ui/display";
import { Segmented, SwitchField } from "../components/ui/fields";

const COLORS = [["W", "Blancas"], ["U", "Azules"], ["B", "Negras"], ["R", "Rojas"], ["G", "Verdes"], ["M", "Multicolor"], ["C", "Incoloras"]];
type Rank = "up" | "down" | "price" | "share";
const RANKS: { id: Rank; label: string }[] = [{ id: "up", label: "Suben" }, { id: "down", label: "Bajan" }, { id: "price", label: "Más caras" }, { id: "share", label: "Más aportan" }];
/** Por debajo de esto, un céntimo ya parece una gran subida. */
const MIN_PRICE = 0.5;

/** Precio de mis cartas al empezar el periodo. null mientras se pide. */
function useRefs(days: number, day: string | null | undefined) {
  const { refs } = useStore();
  const [got, setGot] = useState<{ days: number; refs: Map<string, PriceRef>; error?: string } | null>(null);
  useEffect(() => {
    if (days === 1) return;
    let live = true;
    fetchPriceRefs(days).then((l) => live && setGot({ days, refs: new Map(l.map((r) => [r.card_id, r])) })).catch((e) => live && setGot({ days, refs: new Map(), error: errorText(e) }));
    return () => { live = false; };
  }, [days, day]);
  return days === 1 ? { refs } : got?.days === days ? got : null;
}

const Bar = ({ share, color, dim }: { share: number; color?: string; dim?: boolean }) => (
  <span className="block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${share * 100}%`, background: color, opacity: dim ? 0.45 : 1 }} /></span>
);

export function ValueView() {
  const { items, setMap, prefs, refs: yesterday, valuation, historyOk, progress, sync } = useStore();
  const [period, setPeriod] = useState<Period>("30"), [compare, setCompare] = useState(false), [rank, setRank] = useState<Rank>("up");
  const [open, setOpen] = useState<Card | null>(null);

  const total = items.reduce((n, i) => n + itemValue(i), 0);
  const p = periodOf(period), { points, full } = inPeriod(valuation, period);
  const move = moveOf(points), before = periodBefore(valuation, period), beforeMove = before && moveOf(before);
  const first = valuation[0]?.day, since = points[0]?.day;
  // El primer día aún no hay histórico propio, pero sí el precio que tenían ayer estas mismas cartas.
  const lastDay = totalVariation(items, yesterday), daily = move ? null : lastDay;
  // El día es el de la última lectura: de madrugada, antes de la de hoy, un 0 % no diría nada. Si la víspera no se leyó, no hay dato.
  const day = lastDay && sync?.prices_day && daysBetween(lastDay.since, sync.prices_day) === 1 ? { pct: lastDay.now / lastDay.prev - 1, diff: lastDay.now - lastDay.prev, flow: 0 } : null;
  const ringMove = move ?? (daily && { pct: daily.now / daily.prev - 1, diff: daily.now - daily.prev, flow: 0 });
  const note = move ? (full && period !== "all" ? (period === "365" ? "en un año" : `en ${p.long}`) : `desde el ${shortDate(since)}`) : daily ? `desde el ${shortDate(daily.since)}` : historyOk ? "Mañana verás aquí el primer cambio" : "No se ha podido cargar el histórico";

  const best = valuation.reduce<(typeof valuation)[0] | null>((a, x) => (!a || x.value > a.value ? x : a), null);

  const refDays = period === "all" ? Math.max(1, first ? daysBetween(first, valuation[valuation.length - 1].day) : 1) : p.days;
  const past = useRefs(refDays, sync?.prices_day);
  const lines = useMemo(() => {
    const m = new Map<string, { card: Card; finish: Finish; copies: number; price: number | null; v: Variation | null }>();
    for (const i of items) {
      const k = `${i.card_id} ${i.finish}`, l = m.get(k);
      if (l) l.copies += i.quantity;
      else m.set(k, { card: i.card, finish: i.finish, copies: i.quantity, price: priceFor(i.card, i.finish), v: past ? variation(i.card, i.finish, past.refs.get(i.card_id)) : null });
    }
    return [...m.values()];
  }, [items, past]);
  const ranking = useMemo(() => {
    const change = (l: (typeof lines)[0]) => l.v!.now / l.v!.prev - 1;
    const moved = lines.filter((l) => l.v && Math.max(l.v.now, l.v.prev) >= MIN_PRICE && Math.abs(l.v.now - l.v.prev) > 0.0049);
    if (rank === "up") return moved.filter((l) => change(l) > 0).sort((a, b) => change(b) - change(a));
    if (rank === "down") return moved.filter((l) => change(l) < 0).sort((a, b) => change(a) - change(b));
    const by = rank === "price" ? (l: (typeof lines)[0]) => l.price ?? 0 : (l: (typeof lines)[0]) => (l.price ?? 0) * l.copies;
    return lines.filter((l) => l.price).sort((a, b) => by(b) - by(a));
  }, [lines, rank]).slice(0, 10);

  const where = useMemo(() => {
    const l = [...progress].map(([code, x]) => ({ id: code, name: setMap.get(code)?.name ?? code, value: x.value })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
    const rest = l.slice(l.length > 7 ? 6 : 7);
    return rest.length ? [...l.slice(0, 6), { id: "", name: `Otras ${num(rest.length)}`, value: rest.reduce((n, x) => n + x.value, 0) }] : l;
  }, [progress, setMap]);
  const unpriced = lines.filter((l) => l.price === null).reduce((n, l) => n + l.copies, 0);
  const old = items.reduce((n, i) => n + (missingSince(i.card, i.finish) ? i.quantity : 0), 0);
  const bought = items.filter((i) => i.purchase_price !== null);
  const paid = bought.reduce((n, i) => n + i.purchase_price! * i.quantity, 0), now = bought.reduce((n, i) => n + itemValue(i), 0);
  const colors = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) {
      const c = i.card.colors, k = c.length > 1 ? "M" : c[0] ?? "C";
      m.set(k, (m.get(k) ?? 0) + i.quantity);
    }
    return COLORS.map(([id, label]) => ({ id, label, n: m.get(id) ?? 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  }, [items]);
  const most = Math.max(1, ...colors.map((c) => c.n));
  const late = pricesLate(sync?.prices_day);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <a href="#/coleccion" className="-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-muted"><ChevronLeft size={20} strokeWidth={1.75} />Colección</a>
        <h1 className="sr-only">Valor de tu colección</h1>
        <Segmented label="Periodo" value={period} onValue={setPeriod} options={PERIODS} className="max-w-xl" />
      </header>

      <section className="grid items-center gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-x-12">
        <div className="flex justify-center lg:row-span-2"><ValueRing big index={priceIndex(points)} total={total} move={ringMove} note={note} /></div>
        <Moves amounts cells={[{ name: "Día", move: day }, { name: "Semana", move: moveSince(valuation, 7) }, { name: "Mes", move: moveSince(valuation, 30) }]} />
        <div className="flex min-w-0 flex-col gap-2">
          {points.length > 1 ? <HistoryChart points={points} before={compare ? before : null} height={224} title="Valor de la colección" />
            : historyOk && <p className="max-w-prose text-sm text-muted-foreground">El histórico de tu colección empieza hoy. Mañana habrá dos días y aparecerá la gráfica. Cada carta ya tiene el suyo: ábrela y entra en «Evolución».</p>}
          {before && <SwitchField label="Comparar con el periodo anterior" checked={compare} onChecked={setCompare} />}
        </div>
      </section>

      <dl className="facts glass grid grid-cols-2 overflow-hidden rounded-xl lg:grid-cols-3 [&>div]:flex [&>div]:flex-col [&>div]:gap-1 [&>div]:p-4 [&_dd]:font-semibold [&_dt]:text-xs [&_dt]:text-muted-foreground">
        <div><dt>Cartas</dt><dd>{num(copiesOf(items))}</dd><dd className="text-xs font-normal! text-muted-foreground">{num(new Set(items.map((i) => i.card_id)).size)} distintas</dd></div>
        <div><dt>Máximo histórico</dt><dd>{best ? eur(best.value) : "Sin datos"}</dd>{best && <dd className="text-xs font-normal! text-muted-foreground">{best.day === madridToday() ? "Hoy" : shortDate(best.day)}</dd>}</div>
        <div><dt>Por precios</dt><dd className={!ringMove ? "text-muted-foreground" : ringMove.diff > 0.0049 ? "text-(--up)" : ringMove.diff < -0.0049 ? "text-(--down)" : undefined}>{ringMove ? money(ringMove.diff) : "Sin datos"}</dd></div>
        <div><dt>Por altas y bajas</dt><dd>{move ? money(move.flow) : "—"}</dd></div>
        <div><dt>{period === "all" ? "Primer día guardado" : `${p.long === "1 año" ? "Año" : p.long} ${p.long === "1 año" ? "anterior" : "anteriores"}`}</dt><dd>{period === "all" ? shortDate(first) : beforeMove ? <Percent value={beforeMove.pct} className="font-semibold" /> : <span className="text-muted-foreground">Sin datos</span>}</dd></div>
        <div><dt>Precios de Cardmarket</dt><dd className={late ? "text-destructive" : undefined}>{sync?.prices_at ? dateTime(sync.prices_at) : shortDate(sync?.prices_day)}{late && " (atrasados)"}</dd></div>
      </dl>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <section className="ranking flex flex-col gap-3">
          <h2>{rank === "up" || rank === "down" ? `Tus cartas ${period === "all" ? `desde el ${shortDate(first)}` : period === "365" ? "en un año" : `en ${p.long}`}` : "Tus cartas hoy"}</h2>
          <Segmented label="Clasificación" value={rank} onValue={setRank} options={RANKS} />
          {!past ? <div className="flex flex-col gap-4 py-2" role="status" aria-label="Cargando">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
            : ranking.length === 0 ? <p className="py-2 text-sm text-muted-foreground">{past.refs.size === 0 && rank !== "price" && rank !== "share" ? "error" in past && past.error ? past.error : `Todavía no hay precios de hace ${period === "365" ? "un año" : p.long}. El histórico empieza el 29 sept 2026.` : `Ninguna carta de ${eur(MIN_PRICE)} o más ha ${rank === "up" ? "subido" : "bajado"} en este periodo.`}</p>
            : <ul>{ranking.map((l) => (
              <li key={`${l.card.id} ${l.finish}`} className="border-b last:border-0"><button type="button" className="flex w-full items-center gap-4 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted" onClick={() => setOpen(l.card)}>
                <span className="w-10 shrink-0"><CardImage card={l.card} lang={prefs.language} size="small" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium"><NumberedName card={l.card} /></span><span className="block truncate text-xs text-muted-foreground">{finishLabel(l.finish)}{l.copies > 1 && `, ${num(l.copies)} copias`}, {setMap.get(l.card.set_code)?.name}</span></span>
                <span className="flex shrink-0 flex-col items-end text-sm font-medium">{eur(rank === "share" ? l.price! * l.copies : l.price)}{rank === "share" ? <span className="text-xs font-normal text-muted-foreground">{percent(l.price! * l.copies, total)}</span> : <Change v={l.v} />}</span></button></li>))}</ul>}
        </section>
        <section className="where flex flex-col gap-4">
          <h2>Dónde está el valor</h2>
          <ul className="flex flex-col gap-4 text-sm">{where.map((x) => (
            <li key={x.id} className="flex flex-col gap-2"><span className="flex justify-between gap-4"><span className="truncate">{x.name}</span><span className="shrink-0 font-medium">{eur(x.value)}<span className="ml-2 inline-block w-10 text-right font-normal text-muted-foreground">{percent(x.value, total)}</span></span></span><Bar share={x.value / Math.max(...where.map((w) => w.value))} dim={!x.id} /></li>))}</ul>
          <h2 className="mt-4">Copias por color</h2>
          <ul className="colors flex flex-col gap-4 text-sm">{colors.map((c) => (
            <li key={c.id} className="grid grid-cols-[6rem_minmax(0,1fr)_3rem] items-center gap-4"><span className="text-muted-foreground">{c.label}</span><Bar share={c.n / most} color={`var(--ink-${c.id.toLowerCase()})`} /><span className="text-right font-medium">{num(c.n)}</span></li>))}</ul>
        </section>
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">
        El porcentaje mide solo el cambio de precio: añadir o quitar cartas cambia el total, pero no cuenta como subida ni bajada. {paid > 0 && <>Las cartas con precio de compra te costaron {eur(paid)} y ahora valen {eur(now)}. </>}
        {unpriced > 0 && <>{num(unpriced)} {unpriced === 1 ? "copia no tiene precio y no suma" : "copias no tienen precio y no suman"}. </>}{old > 0 && <>{num(old)} {old === 1 ? "copia cuenta" : "copias cuentan"} con el último precio conocido, porque Cardmarket no da otro. </>}Precios orientativos, iguales para todos los idiomas y estados.
      </p>
      {open && <CardPanel card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
