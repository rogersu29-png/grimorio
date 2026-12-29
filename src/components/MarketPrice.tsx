import { useEffect, useId, useState } from "react";
import { Bookmark, ExternalLink } from "lucide-react";
import { errorText, fetchQuote, type Card, type Finish, type Follow, type PricePoint, type Quote } from "../lib/api";
import { copiesOf, eur, finishLabel, missingSince, num, plural, priceFor, shortDate } from "../lib/cards";
import { cn } from "../lib/cn";
import { cardKey, fetchPrintings } from "../lib/decks";
import { reached, useFollows } from "../lib/follows";
import { byTrend, doubtful, finishIn, marketUrl, parsePrice, quoteFor } from "../lib/market";
import { useStore } from "../lib/store";
import { CardImage } from "./CardList";
import { PriceHistory } from "./PriceHistory";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/display";
import { Input, Segmented, Toggle } from "./ui/fields";

const FEW = 5;
const money = (v: number) => v.toFixed(2).replace(".", ",");

/** Pestaña «Precio» de la ficha: qué vale hoy, seguirla, cuánto suman mis copias, cómo ha cambiado y las demás versiones. */
export function MarketPrice({ card, finish, history, onOpen }: { card: Card; finish: Finish; history: PricePoint[] | null; onOpen: (c: Card, f: Finish) => void }) {
  const { byCard, sync, prefs, setMap } = useStore();
  const [quote, setQuote] = useState<Quote | null | undefined>(undefined), [failed, setFailed] = useState<string | null>(null);
  const [others, setOthers] = useState<Card[]>([]), [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    fetchQuote(card.id).then((q) => live && setQuote(q)).catch((e) => { if (live) { setQuote(null); setFailed(errorText(e)); } });
    fetchPrintings(cardKey(card)).then((l) => live && setOthers(l.filter((c) => c.id !== card.id))).catch(() => undefined);
    return () => { live = false; };
  }, [card]);

  const trend = priceFor(card, finish), old = missingSince(card, finish), { low, avg } = quoteFor(quote, finish);
  const mine = copiesOf((byCard.get(card.id) ?? []).filter((i) => i.finish === finish));
  // Cardmarket vende juntas algunas versiones: el precio es de todas ellas.
  const same = card.cardmarket_id ? others.filter((c) => c.cardmarket_id === card.cardmarket_id && c.finishes.some((f) => card.finishes.includes(f))) : [];
  const sorted = [...others].filter((c) => priceFor(c, finishIn(c, finish)) !== null).sort(byTrend(finish)), listed = all ? sorted : sorted.slice(0, FEW);
  const lines: [string, number | null, string][] = [
    ["Tendencia", trend, old ? `Último precio conocido. Cardmarket no da otro desde el ${shortDate(old)}.` : "Precio de referencia, según las ventas. Si Cardmarket da uno imposible, la menor entre la oferta y la media."],
    ["Desde", low, "La oferta más barata. Puede estar en cualquier estado o idioma."],
    ["Media de 30 días", avg, "Lo que se ha pagado de media en el último mes."]
  ];
  return (
    <div className="market flex flex-col gap-8">
      <div>
        <dl>
          {lines.map(([name, value, text], i) => (
            <div key={name} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 border-b py-3 first:pt-0">
              <dt className="text-sm font-medium">{name}</dt>
              <dd className={i ? "text-base font-medium" : "text-xl leading-7 font-semibold"}>{i && quote === undefined ? <Skeleton className="h-5 w-16" /> : value === null ? <span className="text-sm font-normal text-muted-foreground">Sin datos</span> : eur(value)}</dd>
              <dd className="col-span-2 text-sm text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        {doubtful(trend, low) && <p className="doubt mt-4 rounded-md border border-primary/50 p-4 text-sm">Hasta la oferta más barata supera con mucho a la tendencia. Esta carta se vende poco y la referencia puede no ser fiable.</p>}
        {failed && <p className="mt-4 text-sm text-destructive">No se han podido leer la oferta y la media. {failed}</p>}
        <p className="pt-3 text-xs text-muted-foreground">
          {card.cardmarket_id ? `Cardmarket, ${finishLabel(finish).toLowerCase()}, ${shortDate(sync?.prices_day)}. Se actualiza una vez al día.` : "Cardmarket no identifica esta versión, así que no tiene precio."}
          {card.cardmarket_id && sync?.quotes_day && sync.quotes_day !== sync.prices_day && ` La oferta y la media son del ${shortDate(sync.quotes_day)}.`}
          {same.length > 0 && ` Cardmarket vende esta versión junto con ${same.map((c) => `${setMap.get(c.set_code)?.name ?? c.set_code} ${c.collector_number}`).join(" y ")}: el precio es común.`}
        </p>
      </div>

      <FollowBox key={finish} card={card} finish={finish} />

      {mine > 0 && (
        <section className="mine flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-4"><h3 className="text-base font-semibold">Tienes {plural(mine, "copia", "copias")}</h3><span className="font-semibold">{trend === null ? "Sin precio" : eur(trend * mine)}</span></div>
          <p className="text-sm text-muted-foreground">Valor estimado con la tendencia. No es lo que te pagarían al venderla.</p>
        </section>
      )}

      <section className="flex flex-col gap-4"><h3 className="text-base font-semibold">Evolución</h3><PriceHistory card={card} finish={finish} history={history} /></section>

      {sorted.length > 0 && (
        <section className="others flex flex-col gap-2">
          <h3 className="text-base font-semibold">Otras versiones</h3>
          <ul>{listed.map((c) => {
            const f = finishIn(c, finish), n = copiesOf((byCard.get(c.id) ?? []).filter((i) => i.finish === f));
            return (
              <li key={c.id} className="border-b last:border-0">
                <button type="button" onClick={() => onOpen(c, f)} className="flex min-h-16 w-full items-center gap-3 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted">
                  <CardImage card={c} lang={prefs.language} size="small" className="w-9 shrink-0" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.collector_number} - {setMap.get(c.set_code)?.name ?? c.set_code.toUpperCase()}</span><span className="block text-xs text-muted-foreground">{finishLabel(f)}{n > 0 && <span className="text-foreground">. Tienes {num(n)}</span>}</span></span>
                  <span className="text-sm font-medium">{eur(priceFor(c, f))}</span>
                </button>
              </li>
            );
          })}</ul>
          {sorted.length > FEW && <Button variant="outline" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Ver solo las más baratas" : `Ver las ${num(sorted.length)}`}</Button>}
        </section>
      )}

      <Button asChild variant="outline"><a href={marketUrl(card, finish)} target="_blank" rel="noreferrer">Ver ofertas en Cardmarket<ExternalLink size={16} strokeWidth={1.75} /></a></Button>
    </div>
  );
}

function FollowBox({ card, finish }: { card: Card; finish: Finish }) {
  const { follows, find, follow, unfollow } = useFollows(), f = find(card, finish);
  const [busy, setBusy] = useState(false);
  const toggle = async (on: boolean) => { setBusy(true); await (on ? follow(card, finish) : f && unfollow(f)); setBusy(false); };
  return (
    <section className="follow flex flex-col gap-4 rounded-lg border p-4">
      <label className="flex min-h-6 cursor-pointer items-center justify-between gap-4 text-base font-medium">
        <span className="flex items-center gap-3"><Bookmark size={18} strokeWidth={1.75} className={f ? "fill-primary text-primary" : "text-muted-foreground"} />Seguir el precio</span>
        <Toggle checked={!!f} disabled={busy || !follows} onChecked={(v) => void toggle(v)} />
      </label>
      {f && <AlertForm key={f.id} follow={f} />}
    </section>
  );
}

function AlertForm({ follow: f }: { follow: Follow }) {
  const { setAlert } = useFollows(), id = useId();
  const [text, setText] = useState(f.target === null ? "" : money(Number(f.target))), [when, setWhen] = useState(f.direction), [bad, setBad] = useState(false);
  const save = async (direction: Follow["direction"], raw: string) => {
    const target = raw.trim() === "" ? null : parsePrice(raw);
    if (raw.trim() !== "" && target === null) { setBad(true); return; }
    setBad(false);
    if (target !== null) setText(money(target));
    if (direction === f.direction && target === (f.target === null ? null : Number(f.target))) return;
    if (!(await setAlert(f, { direction, target }))) { setWhen(f.direction); setText(f.target === null ? "" : money(Number(f.target))); }
  };
  return (
    <form className="flex flex-col gap-2 text-sm text-muted-foreground" onSubmit={(e) => { e.preventDefault(); void save(when, text); }}>
      Avísame cuando la tendencia
      <div className="grid grid-cols-[1fr_7.5rem] gap-2">
        <Segmented label="Cuándo avisar" value={when} onValue={(v) => { setWhen(v); void save(v, text); }} options={[{ id: "down", label: "Baje a" }, { id: "up", label: "Suba a" }]} />
        <span className="relative text-foreground">
          <Input aria-label="Precio objetivo en euros" aria-invalid={bad} aria-describedby={id} inputMode="decimal" enterKeyHint="done" placeholder="0,00" className={cn("h-full pr-8 text-right", bad && "border-destructive")} value={text} onChange={(e) => { setText(e.target.value); setBad(false); }} onBlur={() => void save(when, text)} />
          <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted-foreground" aria-hidden="true">€</span>
        </span>
      </div>
      <p id={id} role="status" className={bad ? "text-destructive" : undefined}>
        {bad ? "Escribe un precio, por ejemplo 12,50." : f.target === null ? "Sin precio no hay aviso: solo la tendrás a mano en Mercado." : reached(f) ? "Ya está en ese precio." : `Saldrá un aviso en Mercado cuando ${f.direction === "down" ? "baje" : "suba"} a ${eur(Number(f.target))}.`}
      </p>
    </form>
  );
}
