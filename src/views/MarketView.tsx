import { useEffect, useMemo, useState } from "react";
import { Bookmark, ChevronDown, Search, SearchX } from "lucide-react";
import { SEARCH_LIMIT, errorText, searchCards, type Card, type Finish, type Follow, type MarketCard, type Quote } from "../lib/api";
import { copiesOf, displayName, eur, finishLabel, matchesPicks, missingSince, normalize, num, plural, priceFor, variation } from "../lib/cards";
import { cn } from "../lib/cn";
import { findHere, isPartial, isShort } from "../lib/find";
import { reached, useFollows } from "../lib/follows";
import { quoteFor } from "../lib/market";
import { useStore } from "../lib/store";
import { CardImage, CardList, Counter } from "../components/CardList";
import { CardPanel, type Stop } from "../components/CardPanel";
import { Change } from "../components/Change";
import { ColorField, FilterBar, RarityField } from "../components/FilterBar";
import { NumberedName } from "../components/Mana";
import { TopActions } from "../components/TopActions";
import { Button } from "../components/ui/button";
import { Empty, Notice, RowsSkeleton } from "../components/ui/display";
import { Segmented, SelectField, SwitchField } from "../components/ui/fields";

type Order = "cheap" | "dear" | "new" | "name";
const ORDERS: [Order, string][] = [["cheap", "Más baratas primero"], ["dear", "Más caras primero"], ["new", "Más nuevas primero"], ["name", "De la A a la Z"]];
const FINISHES: Finish[] = ["nonfoil", "foil", "etched"];
interface Filters { q: string; finish: Finish; set: string; owned: boolean; colors: string[]; rarities: string[]; order: Order }
// Al volver a la sección, la búsqueda sigue como estaba.
let kept: Filters = { q: "", finish: "nonfoil", set: "", owned: false, colors: [], rarities: [], order: "cheap" };
const PAGE = 60;
/** A partir de cuántas cartas en seguimiento compensa poder filtrarlas. */
const MANY = 6;

const day = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
type Open = (c: Card, f: Finish, list?: Stop[]) => void;

function MarketRow({ card, finish, quote, note, fresh, onOpen }: { card: Card; finish: Finish; quote?: Quote | null; note?: React.ReactNode; fresh?: boolean; onOpen: Open }) {
  const { prefs, setMap, byCard, refs } = useStore(), { follows, find, follow, unfollow } = useFollows();
  const f = find(card, finish), n = copiesOf((byCard.get(card.id) ?? []).filter((i) => i.finish === finish)), price = priceFor(card, finish), { low } = quoteFor(quote, finish);
  const name = displayName(card, prefs.language);
  return (
    <li className="market-row flex items-center gap-1 border-b last:border-0">
      <button type="button" onClick={() => onOpen(card, finish)} className="-ml-2 flex min-w-0 flex-1 items-center gap-3 rounded-md py-3 pr-1 pl-2 text-left transition-colors hover:bg-muted/60 active:bg-muted md:gap-4 md:pr-2">
        <CardImage card={card} lang={prefs.language} size="small" className="w-12 shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-sm font-medium">{fresh && <i className="mr-2 mb-px inline-block size-2 rounded-full bg-primary" role="img" aria-label="Nuevo" />}<NumberedName card={card} /></span>
          <span className="truncate text-xs text-muted-foreground">{setMap.get(card.set_code)?.name ?? card.set_code.toUpperCase()}, {finishLabel(finish).toLowerCase()}{n > 0 && <span className="text-foreground">. Tienes {num(n)}</span>}</span>
          <span className="text-xs text-muted-foreground">{note ?? (low === null ? "Sin ofertas" : `Desde ${eur(low)}`)}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5"><span className={price === null ? "text-xs text-muted-foreground" : "font-medium"}>{price === null ? "Sin precio" : eur(price)}</span><Change v={variation(card, finish, refs.get(card.id))} old={missingSince(card, finish)} /></span>
      </button>
      <span className="hidden w-28 shrink-0 justify-end md:flex"><Counter card={card} copies={n} name={name} finish={finish} onOpen={(c) => onOpen(c, finish)} /></span>
      <Button variant="ghost" size="icon" className="-mr-3 md:mr-0" aria-pressed={!!f} aria-label={`Seguir el precio de ${name}`} disabled={!follows} onClick={() => void (f ? unfollow(f) : follow(card, finish))}>
        <Bookmark size={18} strokeWidth={1.75} className={cn(f && "fill-primary text-primary")} />
      </Button>
    </li>
  );
}

export function MarketView({ following }: { following: boolean }) {
  const { follows } = useFollows();
  const [open, setOpen] = useState<{ card: Card; finish: Finish; list?: Stop[] } | null>(null);
  const go: Open = (card, finish, list) => setOpen({ card, finish, list });
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between"><h1>Mercado</h1><TopActions ask={false} /></div>
      <Segmented label="Apartado" className="md:max-w-sm" value={following ? "following" : "search"} onValue={(v) => { window.location.hash = v === "search" ? "#/mercado" : "#/mercado/siguiendo"; }}
        options={[{ id: "search", label: "Buscar" }, { id: "following", label: "Siguiendo", count: follows?.length ? num(follows.length) : undefined }]} />
      {following ? <Following onOpen={go} /> : <Finder onOpen={go} />}
      {open && <CardPanel card={open.card} list={open.list} start={open.finish} tab="precio" onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Todas las versiones de una carta, cada una con su precio. Normal y foil nunca se mezclan. */
function Finder({ onOpen }: { onOpen: Open }) {
  const { byCard, setMap, prefs, setPrefs } = useStore();
  const [f, setF] = useState(kept), [found, setFound] = useState<{ q: string; cards: MarketCard[] } | null>(null), [busy, setBusy] = useState(f.q.trim().length > 0), [error, setError] = useState<string | null>(null), [limit, setLimit] = useState(PAGE);
  const { items } = useStore(), text = f.q.trim();
  // Lo tuyo sale al momento, también sin conexión. Mientras llega lo demás, se quedan los resultados de antes que siguen valiendo.
  const own = useMemo(() => [...new Map(items.map((i) => [i.card_id, i.card])).values()], [items]);
  const fresh = found?.q === text, few = text !== "" && isShort(text);
  const cards = useMemo<(Card & { quote?: Quote | null })[] | null>(() => {
    if (!text) return null;
    const got = found?.cards ?? [];
    if (fresh && !few) return got;
    const list = fresh ? got : findHere(got, text), has = new Set(list.map((c) => c.id)), all = [...list, ...findHere(own, text).filter((c) => !has.has(c.id))];
    return fresh || all.length ? all : null;
  }, [text, found, fresh, few, own]);
  const upd = (p: Partial<Filters>) => { setLimit(PAGE); setF((old) => (kept = { ...old, ...p })); };

  useEffect(() => {
    if (!text) { setFound(null); setBusy(false); setError(null); return; }
    let live = true;
    const stop = new AbortController();
    setBusy(true);
    const t = setTimeout(() => {
      searchCards(text, stop.signal)
        .then((c) => { if (live) { setFound({ q: text, cards: c }); setError(null); } })
        .catch((e) => live && setError(errorText(e)))
        .finally(() => live && setBusy(false));
    }, 300);
    return () => { live = false; stop.abort(); clearTimeout(t); };
  }, [text]);

  const all = cards ?? [], finishes = FINISHES.filter((x) => all.some((c) => c.finishes.includes(x)));
  const finish = finishes.includes(f.finish) ? f.finish : finishes[0] ?? "nonfoil";
  const sets = [...new Set(all.map((c) => c.set_code))], set = sets.includes(f.set) ? f.set : "";
  const { exact, rest } = useMemo(() => {
    const word = normalize(f.q), has = (c: Card) => copiesOf((byCard.get(c.id) ?? []).filter((i) => i.finish === finish)) > 0;
    const date = (c: Card) => setMap.get(c.set_code)?.released_at ?? "", sort = (a: Card, b: Card) => a.set_code.localeCompare(b.set_code) || a.sort_key.localeCompare(b.sort_key);
    const compare: Record<Order, (a: Card, b: Card) => number> = {
      cheap: (a, b) => (priceFor(a, finish) ?? Infinity) - (priceFor(b, finish) ?? Infinity) || sort(a, b),
      dear: (a, b) => (priceFor(b, finish) ?? -1) - (priceFor(a, finish) ?? -1) || sort(a, b),
      new: (a, b) => date(b).localeCompare(date(a)) || sort(a, b),
      name: (a, b) => displayName(a, prefs.language).localeCompare(displayName(b, prefs.language), "es") || compare.new(a, b)
    };
    const shown = (cards ?? []).filter((c) => c.finishes.includes(finish) && (!set || c.set_code === set) && (!f.owned || has(c)) && matchesPicks(c, f.colors, f.rarities)).sort((a, b) => compare[f.order](a, b) || 0);
    const isExact = (c: Card) => [c.name, c.name_es ?? ""].some((n) => normalize(n) === word || normalize(n.split(" // ")[0]) === word);
    return { exact: shown.filter(isExact), rest: shown.filter((c) => !isExact(c)) };
  }, [cards, f, finish, set, byCard, setMap, prefs.language]);

  const total = exact.length + rest.length, active = Number(!!set) + Number(f.owned) + Number(f.colors.length > 0) + Number(f.rarities.length > 0), grid = prefs.marketView === "grid";
  // De las cartas que salen de tu colección no se han pedido las ofertas.
  const offers = busy && navigator.onLine ? "Buscando ofertas" : busy || error ? "Ofertas no disponibles" : "Toca para ver ofertas";
  const open: Open = (c, x) => onOpen(c, x, [...exact, ...rest].map((card) => ({ card, finish })));
  const list = (l: (Card & { quote?: Quote | null })[], from: number) => {
    const part = l.slice(0, Math.max(0, limit - from));
    if (!part.length) return null;
    return grid
      ? <CardList cards={part} view="grid" finish={finish} copies={(id) => copiesOf((byCard.get(id) ?? []).filter((i) => i.finish === finish))} onOpen={(c) => open(c, finish)} showSet lit />
      : <ul className="-mt-2">{part.map((c) => <MarketRow key={c.id} card={c} finish={finish} quote={c.quote} note={c.quote === undefined ? offers : undefined} onOpen={open} />)}</ul>;
  };
  return (
    <>
      <FilterBar label="Nombre de la carta" autoFocus q={f.q} onQ={(q) => upd({ q })} active={active} result={`Ver ${plural(total, "versión", "versiones")}`} onReset={() => upd({ set: "", owned: false, colors: [], rarities: [] })}>
        {sets.length > 1 && <SelectField label="Expansión" value={set} onValue={(v) => upd({ set: v })} options={[{ code: "", label: "Todas" }, ...sets.map((c) => ({ code: c, label: setMap.get(c)?.name ?? c.toUpperCase() })).sort((a, b) => a.label.localeCompare(b.label, "es"))]} />}
        <ColorField value={f.colors} onValue={(colors) => upd({ colors })} />
        <RarityField value={f.rarities} onValue={(rarities) => upd({ rarities })} />
        <SwitchField label="Solo las que tengo" checked={f.owned} onChecked={(owned) => upd({ owned })} />
        <div className="flex flex-col gap-2 text-sm text-muted-foreground">Ver las cartas como
          <Segmented label="Ver las cartas como" value={prefs.marketView} onValue={(marketView) => setPrefs({ marketView })} options={[{ id: "list", label: "Lista" }, { id: "grid", label: "Imágenes" }]} />
        </div>
      </FilterBar>
      {error && <Notice>{error}</Notice>}
      {busy && !cards && <RowsSkeleton />}
      {!busy && !cards && !error && <Empty icon={<Search size={32} strokeWidth={1.5} />} title="Busca cualquier carta" text="Escribe su nombre en español o en inglés. Verás todas sus versiones y lo que vale cada una." />}
      {cards?.length === 0 && !busy && <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="No hay ninguna carta con ese nombre" text="Revisa cómo está escrito o prueba con menos letras." />}
      {all.length > 0 && (
        <div className="results flex flex-col gap-4" aria-busy={busy}>
          {finishes.length > 1 && <Segmented label="Acabado" className="md:max-w-sm" value={finish} onValue={(v) => upd({ finish: v })} options={finishes.map((id) => ({ id, label: id === "etched" ? "Etched" : finishLabel(id) }))} />}
          <div className="flex min-h-11 items-center justify-between gap-4 text-sm text-muted-foreground">
            <p role="status">{few && isPartial(text, all) ? `${exact.length > 1 ? `Las versiones de «${displayName(exact[0], prefs.language)}» y, después, las` : "Las"} más jugadas que empiezan por «${text}», una versión de cada una. Escribe más para verlas todas.` : <>{plural(total, "versión", "versiones")}{all.length >= SEARCH_LIMIT && ". Escribe más para afinar"}</>}</p>
            <span className="relative">
              <select aria-label="Ordenar por" value={f.order} onChange={(e) => upd({ order: e.target.value as Order })} className="h-11 cursor-pointer appearance-none rounded-md bg-transparent pr-6 text-right transition-colors hover:text-foreground [&_option]:bg-card [&_option]:text-foreground">
                {ORDERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
              <ChevronDown size={16} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2" aria-hidden="true" />
            </span>
          </div>
          {total === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Ninguna versión cumple los filtros.</p>}
          {list(exact, 0)}
          {exact.length > 0 && rest.length > 0 && limit > exact.length && <h2 className="mt-4 text-base">Otras cartas con «{f.q.trim()}»</h2>}
          {list(rest, exact.length)}
          {total > limit && <Button variant="outline" className="mx-auto" onClick={() => setLimit(limit + 2 * PAGE)}>Mostrar más ({num(total - limit)} restantes)</Button>}
        </div>
      )}
    </>
  );
}

function hitNote(f: Follow) {
  const price = eur(Number(f.target)), when = day(f.hit_day!);
  return reached(f) ? <span className="text-primary">{f.direction === "down" ? "Bajó" : "Subió"} a tu precio, {price}, el {when}</span> : <>Llegó a {eur(Number(f.hit_price))} el {when}. Tu precio: {price}</>;
}
const waitNote = (f: Follow) => (f.target === null ? "Sin aviso" : `Avisa si ${f.direction === "down" ? "baja" : "sube"} a ${eur(Number(f.target))}`);

function Following({ onOpen }: { onOpen: Open }) {
  const { byCard } = useStore(), { follows, error, news, see } = useFollows();
  const [fresh, setFresh] = useState<string[]>([]), [mine, setMine] = useState(false);
  // Al entrar, los avisos quedan vistos; el punto sigue en la fila mientras dure la visita.
  useEffect(() => {
    if (!news || !follows) return;
    setFresh((old) => [...old, ...follows.filter((f) => f.hit_day && !f.seen).map((f) => f.id)]);
    see();
  }, [news, follows, see]);

  if (error && !follows) return <Notice>{error}</Notice>;
  if (!follows) return <RowsSkeleton />;
  if (!follows.length) return (
    <Empty icon={<Bookmark size={32} strokeWidth={1.5} />} title="Todavía no sigues ninguna carta" text="Busca una carta y toca su marcador. Si le pones un precio, saldrá un aviso aquí cuando llegue.">
      <Button asChild><a href="#/mercado">Buscar una carta</a></Button>
    </Empty>
  );
  const own = (f: Follow) => (byCard.get(f.card_id) ?? []).some((i) => i.finish === f.finish), some = follows.length >= MANY && follows.some(own), list = follows.filter((f) => !mine || !some || own(f));
  const hits = list.filter((f) => f.hit_day).sort((a, b) => b.hit_day!.localeCompare(a.hit_day!)), waiting = list.filter((f) => !f.hit_day);
  const row = (f: Follow, note: React.ReactNode) => <MarketRow key={f.id} card={f.card} finish={f.finish} note={note} fresh={fresh.includes(f.id)} onOpen={(c, x) => onOpen(c, x, [...hits, ...waiting])} />;
  return (
    <>
      {some && !follows.every(own) && <SwitchField label="Solo las que tengo" checked={mine} onChecked={setMine} />}
      {hits.length > 0 && <section className="hits flex flex-col gap-2 rounded-lg border border-primary/60 px-4 pt-4 pb-1"><h2>Han llegado a tu precio</h2><ul>{hits.map((f) => row(f, hitNote(f)))}</ul></section>}
      {waiting.length > 0 && <section className="waiting flex flex-col gap-2"><h2 className="section">Siguiendo</h2><ul>{waiting.map((f) => row(f, waitNote(f)))}</ul></section>}
      {byCard.size > 0 && <a href="#/coleccion/valor" className="self-start text-sm text-foreground underline underline-offset-4 hover:no-underline">Ver cuáles suben y bajan en tu colección</a>}
    </>
  );
}
