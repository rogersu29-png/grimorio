import { useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { fetchQuotes, type Card, type Finish, type Quote } from "../lib/api";
import { copiesOf, displayName, eur, finishLabel, missingSince, num, priceFor, rarityColor, variation } from "../lib/cards";
import { cn } from "../lib/cn";
import { cardKey, fetchPrintings } from "../lib/decks";
import { quoteFor } from "../lib/market";
import { useStore } from "../lib/store";
import { CardImage, followPointer } from "./CardList";
import { Change } from "./Change";
import { SetSymbol } from "./SetRow";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/display";
import { Segmented } from "./ui/fields";

/** Una impresión en un acabado. */
export interface Version { card: Card; finish: Finish }

/** Todas las versiones de una carta, de la edición más nueva a la más antigua. Mientras llegan, solo la que se está viendo. */
export function useVersions(card: Card): { versions: Version[]; state: "loading" | "ok" | "failed" } {
  const { setMap } = useStore(), key = cardKey(card);
  const [got, setGot] = useState<{ key: string; cards: Card[] | null } | null>(null);
  useEffect(() => {
    let live = true;
    fetchPrintings(key).then((cards) => live && setGot({ key, cards })).catch(() => live && setGot({ key, cards: null }));
    return () => { live = false; };
  }, [key]);
  const mine = got?.key === key ? got : null, cards = mine?.cards?.length ? mine.cards : null;
  const versions = useMemo(() => {
    const date = (c: Card) => setMap.get(c.set_code)?.released_at ?? "";
    return [...(cards ?? [card])].sort((a, b) => date(b).localeCompare(date(a)) || a.set_code.localeCompare(b.set_code) || a.sort_key.localeCompare(b.sort_key)).flatMap((c) => c.finishes.map((finish) => ({ card: c, finish })));
  }, [cards, cards ? null : card, setMap]);
  return { versions, state: cards ? "ok" : mine ? "failed" : "loading" };
}

const FIRST = 24, MORE = 60;

/** Oferta más barata de las cartas que se van enseñando. */
function useQuotes(ids: string[]) {
  const [quotes, setQuotes] = useState<Map<string, Quote | null>>(new Map()), key = ids.join();
  useEffect(() => {
    const need = ids.filter((id) => !quotes.has(id));
    if (!need.length) return;
    let live = true;
    // Si no se pueden leer, se ve solo la tendencia.
    fetchQuotes(need).catch(() => new Map<string, Quote>()).then((q) => live && setQuotes((old) => new Map([...old, ...need.map((id) => [id, q.get(id) ?? null] as const)])));
    return () => { live = false; };
  }, [key]);
  return quotes;
}

/** Pestaña «Versiones»: por edición, con lo que vale cada una y cuántas se tienen. */
export function Versions({ versions, state, current, onOpen, onFull }: { versions: Version[]; state: "loading" | "ok" | "failed"; current: Version; onOpen: (v: Version) => void; onFull: (index: number) => void }) {
  const { byCard, prefs, setMap, quickChange } = useStore(), [limit, setLimit] = useState(FIRST);
  const shown = versions.slice(0, limit), quotes = useQuotes([...new Set(shown.map((v) => v.card.id))]);
  return (
    <div className="versions flex flex-col gap-5 pt-3">
      {shown.map((v, i) => {
        if (i && shown[i - 1].card.set_code === v.card.set_code) return null;
        const set = setMap.get(v.card.set_code), name = set?.name ?? v.card.set_code.toUpperCase();
        return (
          <section key={v.card.set_code} aria-label={name}>
            <h3 className="flex min-h-8 items-center gap-2 text-sm font-medium"><SetSymbol set={set} size={18} /><span className="min-w-0 truncate">{name}</span>{set?.released_at && <span className="font-normal text-muted-foreground">{set.released_at.slice(0, 4)}</span>}</h3>
            <ul>{shown.map((x, k) => {
              if (x.card.set_code !== v.card.set_code) return null;
              const n = copiesOf((byCard.get(x.card.id) ?? []).filter((c) => c.finish === x.finish)), price = priceFor(x.card, x.finish), q = quotes.get(x.card.id), { low } = quoteFor(q, x.finish);
              const on = x.card.id === current.card.id && x.finish === current.finish, title = `${name} ${x.card.collector_number}, ${finishLabel(x.finish).toLowerCase()}`;
              return (
                <li key={`${x.card.id} ${x.finish}`} className={cn("version -mx-2 flex items-center gap-1 rounded-md border-b px-2 last:border-0", on && "border-transparent bg-muted/60")}>
                  <button type="button" className="foil w-10 shrink-0 rounded-[4.75%/3.4%] py-2" aria-label={`Ver entera: ${title}`} onClick={() => onFull(k)}><CardImage card={x.card} lang={prefs.language} size="small" /></button>
                  <button type="button" aria-current={on || undefined} onClick={() => onOpen(x)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-md px-2 text-left transition-colors hover:bg-muted/60 active:bg-muted">
                    <span className="min-w-0 flex-1 text-sm"><span className="block truncate">{x.card.collector_number}, {finishLabel(x.finish).toLowerCase()}</span><span className={cn("block text-xs", !n && "text-muted-foreground")}>{n ? `Tienes ${num(n)}` : "No la tienes"}</span></span>
                    <span className="flex shrink-0 flex-col items-end"><span className={price === null ? "text-xs text-muted-foreground" : "text-sm font-medium"}>{price === null ? "Sin precio" : eur(price)}</span>
                      {q === undefined ? <Skeleton className="mt-1 h-3 w-14" /> : low !== null && <span className="text-xs text-muted-foreground">desde {eur(low)}</span>}</span>
                  </button>
                  <Button variant="ghost" size="icon" className="-mr-2 hover:text-primary" aria-label={`Añadir ${title}`} onClick={() => quickChange(x.card, 1, x.finish)}><Plus size={18} strokeWidth={1.75} /></Button>
                </li>
              );
            })}</ul>
          </section>
        );
      })}
      {state === "loading" && <div className="flex flex-col gap-3" role="status" aria-label="Cargando las demás versiones"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>}
      {state === "failed" && <p className="text-sm text-muted-foreground">No se han podido cargar las demás versiones.</p>}
      {versions.length > limit && <Button variant="outline" onClick={() => setLimit(limit + MORE)}>Mostrar más ({num(versions.length - limit)} restantes)</Button>}
      <p className="text-xs text-muted-foreground">El precio grande es la tendencia de Cardmarket. «Desde» es la oferta más barata, en cualquier estado o idioma.</p>
    </div>
  );
}

/** La carta entera, con el texto debajo y no encima. */
export function FullCard({ version: { card, finish }, spanish, onSpanish, canSwitch, text }: { version: Version; spanish: boolean; onSpanish: (v: boolean) => void; canSwitch: boolean; text: React.ReactNode }) {
  const { byCard, refs, setMap, prefs, quickChange } = useStore(), [face, setFace] = useState<"front" | "back">("front");
  const lang = spanish ? "es" : "en", price = priceFor(card, finish), low = quoteFor(useQuotes([card.id]).get(card.id), finish).low;
  const n = copiesOf((byCard.get(card.id) ?? []).filter((c) => c.finish === finish));
  return (
    <div className="full grid gap-6 md:grid-cols-[22rem_minmax(0,1fr)] md:gap-10">
      <div className="mx-auto flex w-full max-w-72 flex-col gap-3 md:max-w-none">
        <div className="foil glow rounded-[4.75%/3.4%]" data-owned data-foil={finish !== "nonfoil"} style={{ "--glow": rarityColor(card.rarity) } as React.CSSProperties} onPointerMove={followPointer}><CardImage card={card} lang={lang} size="large" face={face} /></div>
        {card.has_back && <Button variant="outline" onClick={() => setFace(face === "front" ? "back" : "front")}><RefreshCw size={16} strokeWidth={1.75} />Girar</Button>}
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0"><p className="font-medium">{card.collector_number} - {displayName(card, lang)}</p><p className="text-sm text-muted-foreground">{setMap.get(card.set_code)?.name ?? card.set_code.toUpperCase()}, {finishLabel(finish).toLowerCase()}</p>{n > 0 && <p className="text-sm">Tienes {num(n)}</p>}</div>
          <div className="shrink-0 text-right"><p className={price === null ? "text-sm text-muted-foreground" : "text-lg leading-6 font-semibold"}>{price === null ? "Sin precio" : eur(price)}</p><Change v={variation(card, finish, refs.get(card.id))} old={missingSince(card, finish)} />{low !== null && <p className="text-xs text-muted-foreground">desde {eur(low)}</p>}</div>
        </div>
        {canSwitch && <Segmented className="lang" label="Idioma de la carta" value={lang} onValue={(v) => onSpanish(v === "es")} options={[{ id: "es", label: "Español" }, { id: "en", label: "Original" }]} />}
        {text}
        <Button className="w-full" onClick={() => quickChange(card, 1, finish)}><Plus size={18} strokeWidth={1.75} />Añadir a mi colección</Button>
        {spanish && prefs.language === "es" && card.name_es && !card.id_es && <p className="text-xs text-muted-foreground">Esta edición no se imprimió en español.</p>}
      </div>
    </div>
  );
}
