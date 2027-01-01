import { memo, useState } from "react";
import { Check, ImageOff, Minus, Plus } from "lucide-react";
import type { Card, Finish } from "../lib/api";
import { useStore } from "../lib/store";
import { useMore } from "../lib/more";
import { cn } from "../lib/cn";
import type { CardSize, ViewMode } from "../lib/uiPrefs";
import { displayName, eur, imageUrl, num, priceFor, rarityColor, totalVariation, variation, type Variation, missingSince } from "../lib/cards";
import { Change } from "./Change";
import { NumberedName } from "./Mana";
import { useOwn } from "./Own";
import { Button } from "./ui/button";
import { CARD_GRID, Rarity } from "./ui/display";

/** El borde negro de las cartas que se enseñan con la imagen de la de borde blanco. */
export const BlackEdge = () => <svg viewBox="0 0 63 88" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full rounded-[4.75%/3.4%]"><path fillRule="evenodd" fill="#151313" d="M0 0H63V88H0ZM2.7 2.7V85.3H60.3V2.7Z" /></svg>;

export function CardImage({ card, lang, size = "normal", face = "front", className }: { card: Card; lang: string; size?: "small" | "normal" | "large"; face?: "front" | "back"; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = imageUrl(card, size, lang, face);
  const shape = cn("block aspect-[63/88] w-full rounded-[4.75%/3.4%] bg-muted", className);
  // En una miniatura no cabe el texto: se queda el hueco.
  if ((!url || failed === url) && size === "small") return <span className={cn(shape, "grid place-content-center text-muted-foreground")}><ImageOff size={16} strokeWidth={1.75} aria-label="Imagen no disponible" /></span>;
  if (!url || failed === url) return <span className={cn(shape, "grid place-content-center gap-2 p-4 text-center text-sm text-muted-foreground")}><strong className="font-medium text-foreground">{displayName(card, lang)}</strong>Imagen no disponible</span>;
  const image = <img src={url} alt="" loading="lazy" decoding="async" className={card.image_id ? "size-full object-cover" : cn(shape, "object-cover")} onError={() => setFailed(url)} />;
  return card.image_id ? <span className={cn(shape, "relative overflow-hidden")}>{image}<BlackEdge /></span> : image;
}

/** Hace que el reflejo de foil siga al ratón sin volver a pintar la lista. */
export const followPointer = (e: React.PointerEvent<HTMLElement>) => {
  if (e.pointerType !== "mouse") return;
  const el = e.currentTarget, r = el.getBoundingClientRect();
  el.style.setProperty("--x", `${((e.clientX - r.left) / r.width) * 100}%`);
  el.style.setProperty("--y", `${((e.clientY - r.top) / r.height) * 100}%`);
};

export function Counter({ card, copies, name, onOpen, finish }: { card: Card; copies: number; name: string; onOpen: (c: Card) => void; finish?: Finish }) {
  const { quickChange, waiting } = useStore(), wait = waiting.has(card.id);
  const button = "w-9 rounded-full hover:text-primary";
  return (
    <span className="counter -mr-2 flex shrink-0 items-center">
      {copies > 0 && <>
        <Button variant="ghost" size="icon" className={button} aria-label={`Quitar una copia de ${name}`} onClick={() => { if (!quickChange(card, -1, finish)) onOpen(card); }}><Minus size={16} strokeWidth={1.75} /></Button>
        <b className="copies min-w-5 text-center text-sm font-semibold text-(--title-soft)" aria-label={`Tienes ${copies}${wait ? ", sin guardar todavía" : ""}`}>{num(copies)}{wait && <i className="wait mx-auto mt-0.5 block size-1.5 rounded-full bg-primary" title="Sin guardar todavía" />}</b>
      </>}
      <Button variant="ghost" size="icon" className={button} aria-label={`Añadir una copia de ${name}`} onClick={() => quickChange(card, 1, finish)}><Plus size={18} strokeWidth={1.75} /></Button>
    </span>
  );
}

const Mark = ({ on, className }: { on: boolean; className?: string }) => (
  <span className={cn("mark grid size-8 shrink-0 place-items-center rounded-full border-2 transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-white/80 bg-black/60", className)} aria-hidden="true">{on && <Check size={18} strokeWidth={2.5} />}</span>
);

const Price = ({ value, own }: { value: number | null; own?: boolean }) => { const mine = useOwn(); return <>{own ? mine.eur(value) : eur(value)}</>; };
/** En las cartas pequeñas no caben los botones: se ve cuántas hay y se cambian desde la ficha. */
function Few({ card, copies }: { card: Card; copies: number }) {
  const wait = useStore().waiting.has(card.id);
  return copies > 0 ? <b className="copies flex items-center gap-1 font-semibold text-(--title-soft)">×{num(copies)}{wait && <i className="wait size-1.5 rounded-full bg-primary" title="Sin guardar todavía" />}</b> : null;
}

const Note = ({ children }: { children: React.ReactNode }) => <span className="note block text-xs font-normal text-muted-foreground">{children}</span>;

interface ItemProps { card: Card; copies: number; price: number | null; /** El precio es el valor de las copias del usuario. */ own?: boolean; change: Variation | null; old: string | null; /** Lo que se dice bajo el precio, en lugar del cambio. */ note?: string; onOpen: (c: Card) => void; showSet?: boolean; lit?: boolean; mark?: (c: Card) => void; finish?: Finish }

/** Las grandes y las medianas van en su marco. A las pequeñas se lo comería. */
const FRAME: Record<CardSize, string> = { l: "tile rounded-2xl p-1.5 [contain-intrinsic-size:auto_340px]", m: "tile rounded-xl p-1 [contain-intrinsic-size:auto_270px]", s: "-m-1 p-1 [contain-intrinsic-size:auto_160px]" };

const Tile = memo(function Tile({ card, copies, price, own, change, old, note, onOpen, showSet, lit, mark, finish }: ItemProps) {
  const { prefs, setMap } = useStore();
  const name = displayName(card, prefs.language), { cardSize: size, showName, showPrice, showCopies } = prefs;
  const set = showSet && showName && <span className="block truncate text-xs text-muted-foreground">{setMap.get(card.set_code)?.name ?? card.set_code.toUpperCase()}</span>;
  const counter = showCopies && <Counter card={card} copies={copies} name={name} onOpen={onOpen} finish={finish} />;
  return (
    <article className={cn("card [content-visibility:auto]", FRAME[size])} data-owned={copies > 0}>
      <button type="button" className="card-face foil glow group block w-full rounded-[4.75%/3.4%]" data-owned={copies > 0} style={{ "--glow": rarityColor(card.rarity) } as React.CSSProperties} onPointerMove={followPointer}
        onClick={() => (mark ?? onOpen)(card)} aria-pressed={mark ? copies > 0 : undefined} aria-label={copies ? `${name}, tienes ${copies}` : `${name}, no la tienes`}>
        <CardImage card={card} lang={prefs.language} size={size === "s" ? "small" : "normal"} className={cn("transition-opacity", !copies && !lit && "opacity-40 group-hover:opacity-90")} />
        {mark && <Mark on={copies > 0} className="absolute top-2 right-2 z-10" />}
      </button>
      {showName && <p className={cn("tile-name truncate", size === "s" ? "mt-1 text-xs" : "mt-2 px-1 text-sm")} title={name}><NumberedName card={card} /></p>}
      {size === "l" ? (showPrice || showCopies || set) && (
        <div className="flex min-h-11 items-center justify-between gap-1 pl-1">
          <span className="min-w-0">
            {showPrice && <><span className="block text-sm font-medium"><Price value={price} own={own} /></span>{note ? <Note>{note}</Note> : <Change v={change} old={old} own={own} className="block" />}</>}
            {set}
          </span>
          {counter}
        </div>
      ) : size === "m" ? <>
        {showPrice && <p className="flex flex-wrap items-baseline justify-between gap-x-2 px-1 text-sm font-medium"><Price value={price} own={own} />{note ? <Note>{note}</Note> : <Change v={change} old={old} own={own} />}</p>}
        {set}
        {/* Los botones se reparten el ancho: en un móvil estrecho no caben a su medida. */}
        {counter && <div className="flex [&_button]:w-auto [&_button]:flex-1 [&>.counter]:mr-0 [&>.counter]:w-full">{counter}</div>}
      </> : (showPrice || (showCopies && copies > 0)) && (
        <p className="flex flex-wrap items-baseline justify-between gap-x-1 text-xs">{showPrice && <span><Price value={price} own={own} /></span>}{showCopies && <Few card={card} copies={copies} />}</p>
      )}
    </article>
  );
});

const Row = memo(function Row({ card, copies, price, own, change, old, note, onOpen, showSet, mark, finish }: ItemProps) {
  const { prefs, setMap } = useStore();
  const name = displayName(card, prefs.language);
  return (
    <li className="flex items-center gap-2 border-b py-2 last:border-0">
      <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md text-left transition-colors hover:bg-muted/60 active:bg-muted" aria-pressed={mark ? copies > 0 : undefined} onClick={() => (mark ?? onOpen)(card)}>
        {mark && <Mark on={copies > 0} />}
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate", copies ? "font-medium" : "text-muted-foreground")}><NumberedName card={card} /></span>
          <span className="block truncate text-xs text-muted-foreground"><Rarity rarity={card.rarity} />{showSet && `, ${setMap.get(card.set_code)?.name ?? card.set_code}`}</span>
        </span>
        {prefs.showPrice && <span className="flex w-18 shrink-0 flex-col items-end text-sm"><Price value={price} own={own} />{note ? <Note>{note}</Note> : <Change v={change} old={old} own={own} />}</span>}
      </button>
      {prefs.showCopies && <Counter card={card} copies={copies} name={name} onOpen={onOpen} finish={finish} />}
    </li>
  );
});

export function CardList({ cards, copies, onOpen, showSet, priceOf, note, lit, mark, finish, view }: {
  cards: Card[]; copies: (id: string) => number; onOpen: (c: Card) => void; showSet?: boolean; priceOf?: (c: Card) => number | null; /** Lo que se dice bajo el precio, en lugar del cambio. */ note?: (c: Card) => string; lit?: boolean;
  /** Con «mark», tocar una carta la marca como «tengo» o «no tengo» en vez de abrirla. */
  mark?: (c: Card) => void;
  /** Precio, cambio y copias de este acabado. Sin él, normal o, si no existe, foil. */
  finish?: Finish;
  view?: ViewMode;
}) {
  const { prefs, byCard, refs } = useStore();
  const [limit, setLimit] = useState(60);
  const more = cards.length > limit, end = useMore(more, () => setLimit((n) => n + 120));
  const grid = (view ?? prefs.view) === "grid";
  const kind = (c: Card): Finish => finish ?? (c.eur !== null ? "nonfoil" : "foil");
  // Con «priceOf» el precio es el de todas mis copias; si no, el de una copia normal o, si no existe, foil.
  const changeOf = (c: Card) => priceOf ? totalVariation(byCard.get(c.id) ?? [], refs) : variation(c, kind(c), refs.get(c.id));
  const oldOf = (c: Card) => {
    if (!priceOf) return missingSince(c, kind(c));
    const dates = (byCard.get(c.id) ?? []).map((i) => missingSince(i.card, i.finish));
    return dates.length && dates.every(Boolean) ? dates[0] : null;
  };
  const Item = grid ? Tile : Row;
  const list = cards.slice(0, limit).map((c) => <Item key={c.id} card={c} copies={copies(c.id)} price={priceOf ? priceOf(c) : finish ? priceFor(c, finish) : c.eur ?? c.eur_min} own={!!priceOf} change={changeOf(c)} old={oldOf(c)} note={note?.(c)} onOpen={onOpen} showSet={showSet} lit={lit} mark={mark} finish={finish} />);
  return (
    <>
      {grid ? <div className={CARD_GRID[prefs.cardSize]}>{list}</div> : <ul>{list}</ul>}
      {more && <div ref={end}><Button variant="outline" className="mx-auto mt-6 flex" onClick={() => setLimit(limit + 120)}>Mostrar más ({num(cards.length - limit)} restantes)</Button></div>}
    </>
  );
}
