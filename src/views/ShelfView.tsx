import { useMemo, useState } from "react";
import { SearchX, SquareStack } from "lucide-react";
import { cn } from "../lib/cn";
import { eur, normalize, num, plural, shortDate } from "../lib/cards";
import { useMore } from "../lib/more";
import { SHOP_GROUPS, deckTitle, eventFormat, eventName, groupOfType, leadArt, placeText, typeLabel, useShelf, type ShelfDeck, type ShopGroup } from "../lib/shelf";
import { useStore } from "../lib/store";
import { DeckBox } from "../components/DeckBox";
import { ColorField, FilterBar } from "../components/FilterBar";
import { SetSymbol } from "../components/SetRow";
import { Button } from "../components/ui/button";
import { Empty, Notice, Progress } from "../components/ui/display";
import { Chips, SelectField, SwitchField } from "../components/ui/fields";
import { BOX_GRID, BoxesSkeleton } from "./DecksView";

/** «TOP»: los grandes torneos que se adelantan. En el PC se enseña una fila justa. */
const PAGE = 36, TOP = 6;
const SORTS = [{ code: "new", label: "Más recientes" }, { code: "mine", label: "De los que más cartas tienes" }, { code: "cheap", label: "Más baratos de completar" }, { code: "dear", label: "Más caros" }];
type Sort = "new" | "mine" | "cheap" | "dear";
/** De las que hay que conseguir, qué parte se tiene. Las básicas no cuentan. */
const share = (d: ShelfDeck) => (d.own - d.free) / Math.max(1, d.total - d.free);
const by: Record<Sort, (a: ShelfDeck, b: ShelfDeck) => number> = {
  new: () => 0, mine: (a, b) => share(b) - share(a),
  // Los que no tienen precio, al final.
  cheap: (a, b) => (a.cost ? a.left! : Infinity) - (b.cost ? b.left! : Infinity), dear: (a, b) => (b.cost ?? 0) - (a.cost ?? 0)
};
const hasColors = (d: ShelfDeck, colors: string[]) => !colors.length || (colors.includes("C") ? !d.colors.length : colors.every((c) => d.colors.includes(c)));
const says = (word: string, ...texts: (string | null | undefined)[]) => texts.some((t) => t && normalize(t).includes(word));

function Box({ deck: d, about, stamp }: { deck: ShelfDeck; about: React.ReactNode; stamp?: React.ReactNode }) {
  const { prefs } = useStore(), title = deckTitle(d, prefs.language), own = d.own - d.free, need = d.total - d.free;
  return (
    <a href={`#/catalogo/${d.id}`} className="shelf-deck group flex min-w-0 flex-col rounded-lg outline-offset-4 [contain-intrinsic-size:auto_320px]">
      <DeckBox art={leadArt(d.lead?.id)} artist={d.lead?.artist} colors={d.colors} stamp={stamp} />
      <strong className="mt-4 line-clamp-2 leading-5 font-medium break-words">{title}</strong>
      <span className="mt-1 text-xs text-muted-foreground">{about}</span>
      <span className="mt-1 text-sm">{d.cost ? eur(d.cost) : "Sin precio"}</span>
      {own > 0 && <><Progress pct={(own / need) * 100} label={`Cartas que tienes de ${title}`} className="mt-2" /><span className="mt-1 text-xs text-muted-foreground">{own >= need ? "Lo tienes entero" : <>Tienes {num(own)} de {num(need)}{d.cost ? `, te falta ${eur(d.left)}` : ""}</>}</span></>}
    </a>
  );
}

/** La rejilla de cajas, que se alarga sola. */
function Boxes({ decks, rows, onRows, children }: { decks: ShelfDeck[]; rows: number; onRows: (n: number) => void; children: (d: ShelfDeck) => React.ReactNode }) {
  const more = decks.length > rows, end = useMore(more, () => onRows(rows + PAGE * 2));
  return <><div className={BOX_GRID}>{decks.slice(0, rows).map(children)}</div>{more && <div ref={end} aria-hidden="true" />}</>;
}
const Foot = ({ children }: { children: React.ReactNode }) => <p className="max-w-prose border-t pt-4 text-xs text-muted-foreground">{children} El precio es el de la edición más barata de cada carta, sin tierras básicas.</p>;
const Stale = ({ error, retry }: { error: string; retry: () => void }) => <Notice>{error} Ves lo último que se guardó.<Button variant="outline" onClick={retry}>Reintentar</Button></Notice>;
const Failed = ({ error, retry }: { error: string; retry: () => void }) => <Notice>{error}<Button variant="outline" onClick={retry}>Reintentar</Button></Notice>;

// Se conservan al abrir un mazo y volver.
const SHOP = { q: "", group: "all" as ShopGroup | "all", colors: [] as string[], year: "", sort: "new" as Sort, rows: PAGE };
const shopMemory = { ...SHOP };

/** Todos los mazos que se han vendido hechos. */
export function ShopView() {
  const { shelf, error, retry } = useShelf("shop"), { setMap } = useStore(), [f, setF] = useState({ ...shopMemory });
  const upd = (p: Partial<typeof SHOP>) => { Object.assign(shopMemory, "rows" in p ? p : { ...p, rows: PAGE }); setF({ ...shopMemory }); };
  const decks = shelf?.decks ?? [];
  const years = useMemo(() => [...new Set(decks.map((d) => d.day.slice(0, 4)).filter(Boolean))].sort().reverse(), [shelf]);
  const groups = useMemo(() => { const has = new Set(decks.map((d) => groupOfType(d.type))); return SHOP_GROUPS.filter((g) => g.id === "all" || has.has(g.id)); }, [shelf]);
  const shown = useMemo(() => {
    const word = normalize(f.q);
    return decks.filter((d) => (f.group === "all" || groupOfType(d.type) === f.group) && (!f.year || d.day.startsWith(f.year)) && hasColors(d, f.colors)
      && (!word || says(word, d.name, d.lead?.name, d.lead?.es, d.set && setMap.get(d.set)?.name, typeLabel(d.type)))).sort(by[f.sort]);
  }, [shelf, f.q, f.group, f.year, f.colors, f.sort, setMap]);
  if (!shelf) return error ? <Failed error={error} retry={retry} /> : <BoxesSkeleton n={6} />;
  const active = Number(!!f.year) + f.colors.length + Number(f.sort !== SHOP.sort);
  return (
    <div className="shop flex flex-col gap-6">
      {error && <Stale error={error} retry={retry} />}
      <FilterBar q={f.q} onQ={(q) => upd({ q })} label="Mazo o comandante" active={active} result={`Ver ${plural(shown.length, "mazo", "mazos")}`} onReset={() => upd({ year: "", colors: [], sort: SHOP.sort })}>
        <SelectField label="Ordenar por" value={f.sort} options={SORTS} onValue={(sort) => upd({ sort: sort as Sort })} />
        <SelectField label="Año" value={f.year} options={[{ code: "", label: "Todos" }, ...years.map((y) => ({ code: y, label: y }))]} onValue={(year) => upd({ year })} />
        <ColorField value={f.colors} onValue={(colors) => upd({ colors })} />
      </FilterBar>
      <Chips label="Tipo de mazo" value={f.group} onValue={(group) => upd({ group })} options={groups} />
      <p className="-mt-2 text-sm text-muted-foreground" role="status">{plural(shown.length, "mazo", "mazos")}</p>
      {shown.length === 0 ? <Empty icon={<SearchX size={32} strokeWidth={1.5} />} title="Ningún mazo coincide" text="Prueba con otro nombre o quita los filtros."><Button variant="outline" onClick={() => upd(SHOP)}>Quitar todo</Button></Empty>
        : <Boxes decks={shown} rows={f.rows} onRows={(rows) => upd({ rows })}>{(d) => {
          const set = d.set ? setMap.get(d.set) : undefined;
          return <Box key={d.id} deck={d} about={`${typeLabel(d.type)}${d.day ? `, ${d.day.slice(0, 4)}` : ""}`} stamp={set?.icon_svg_uri ? <SetSymbol set={set} size={18} /> : undefined} />;
        }}</Boxes>}
      <Foot>Listas de MTGJSON.</Foot>
    </div>
  );
}

const EVENT = { q: "", format: "all", level: "", winners: true, colors: [] as string[], sort: "new" as Sort, rows: PAGE };
const eventMemory = { ...EVENT };
const ORDER = ["Standard", "Pioneer", "Modern", "Legacy", "Vintage", "Pauper", "Commander", "Duel Commander"];

/** Los mazos que ganan torneos de nivel. La lista se renueva sola. */
export function EventsView() {
  const { shelf, error, retry } = useShelf("event"), [f, setF] = useState({ ...eventMemory });
  const upd = (p: Partial<typeof EVENT>) => { Object.assign(eventMemory, "rows" in p ? p : { ...p, rows: PAGE }); setF({ ...eventMemory }); };
  const decks = shelf?.decks ?? [], last = shelf?.events[0]?.held;
  const formats = useMemo(() => { const has = new Set(shelf?.events.map((e) => e.format)); return [{ id: "all", label: "Todos" }, ...ORDER.filter((x) => has.has(x)).map((id) => ({ id, label: eventFormat(id) }))]; }, [shelf]);
  const shown = useMemo(() => {
    const word = normalize(f.q);
    return decks.filter((d) => d.event && (!f.winners || d.best) && (f.format === "all" || d.event.format === f.format) && (!f.level || String(d.event.level) === f.level) && hasColors(d, f.colors)
      && (!word || says(word, d.lead?.name, d.lead?.es, d.mate?.name, d.mate?.es, d.event.name, d.player))).sort(by[f.sort]);
  }, [shelf, f.q, f.format, f.level, f.winners, f.colors, f.sort]);
  if (!shelf) return error ? <Failed error={error} retry={retry} /> : <BoxesSkeleton n={6} />;
  const active = Number(!!f.level) + Number(!f.winners) + f.colors.length + Number(f.sort !== EVENT.sort);
  // Sin buscar ni filtrar, los grandes torneos van delante: son pocos y se perderían entre los Challenge de cada día.
  const plain = !f.q && !active, big = plain ? shown.filter((d) => d.event!.level === 3) : [], rest = big.length ? shown.filter((d) => d.event!.level !== 3) : shown;
  const box = (d: ShelfDeck) => { const e = d.event!; return <Box key={d.id} deck={d} about={<><span className="line-clamp-2 break-words">{eventName(e.name)}</span><span className="block">{shortDate(e.held)}, {plural(e.players, "jugador", "jugadores")}</span>{f.format === "all" && <span className="block">{eventFormat(e.format)}</span>}</>} stamp={<b className="deck-box-place" aria-label={`Puesto ${d.place}`}>{placeText(d.place)}</b>} />; };
  return (
    <div className="events-shelf flex flex-col gap-6">
      {error && <Stale error={error} retry={retry} />}
      <FilterBar q={f.q} onQ={(q) => upd({ q })} label="Carta, torneo o jugador" active={active} result={`Ver ${plural(shown.length, "mazo", "mazos")}`} onReset={() => upd({ level: "", winners: true, colors: [], sort: EVENT.sort })}>
        <SwitchField label="Solo el mejor de cada torneo" checked={f.winners} onChecked={(winners) => upd({ winners })} />
        <SelectField label="Nivel" value={f.level} options={[{ code: "", label: "Todos" }, ...[3, 2, 1].map((n) => ({ code: String(n), label: { 3: "Grandes torneos", 2: "Clasificatorios", 1: "Challenge de Magic Online" }[n]! }))]} onValue={(level) => upd({ level })} />
        <SelectField label="Ordenar por" value={f.sort} options={SORTS} onValue={(sort) => upd({ sort: sort as Sort })} />
        <ColorField value={f.colors} onValue={(colors) => upd({ colors })} />
      </FilterBar>
      <Chips label="Formato" value={f.format} onValue={(format) => upd({ format })} options={formats} />
      {shown.length === 0 && <Empty icon={<SquareStack size={32} strokeWidth={1.5} />} title="Ningún mazo coincide" text="Prueba con otro nombre, otro formato o sin filtros."><Button variant="outline" onClick={() => upd(EVENT)}>Quitar todo</Button></Empty>}
      {big.length > 0 && <section className="big flex flex-col gap-4">
        <div className="flex min-h-11 items-center justify-between gap-4"><h2 className="section">Grandes torneos</h2>{big.length > TOP && <Button variant="link" size="inline" onClick={() => upd({ level: "3" })}>Ver los {num(big.length)}</Button>}</div>
        <div className={cn(BOX_GRID, "lg:max-xl:[&>:nth-child(n+5)]:hidden xl:max-2xl:[&>:nth-child(n+6)]:hidden")}>{big.slice(0, TOP).map(box)}</div></section>}
      {rest.length > 0 && <section className="flex flex-col gap-4">
        <div className="flex min-h-11 items-center justify-between gap-4"><h2 className="section">{big.length > 0 ? "Últimos ganadores" : f.level ? { 3: "Grandes torneos", 2: "Clasificatorios", 1: "Challenge" }[f.level as "1" | "2" | "3"] : f.winners ? "Ganadores" : "Mejores mazos"}</h2><p className="text-sm text-muted-foreground" role="status">{plural(rest.length, "mazo", "mazos")}</p></div>
        <Boxes decks={rest} rows={f.rows} onRows={(rows) => upd({ rows })}>{box}</Boxes></section>}
      <Foot>{last && `Hasta el ${shortDate(last)}. Se mira cada día si hay resultados nuevos. `}Torneos de Magic Online, Melee y GetPaird. Los mazos no traen nombre: se muestran las dos cartas que más los distinguen.</Foot>
    </div>
  );
}
