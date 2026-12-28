import { memo, useState } from "react";
import { Plus } from "lucide-react";
import type { Card } from "../lib/api";
import { useStore } from "../lib/store";
import { cn } from "../lib/cn";
import { displayName, eur, imageUrl, num } from "../lib/cards";
import { Button } from "./ui/button";
import { CARD_GRID, Rarity } from "./ui/display";

export function CardImage({ card, lang, size = "normal", face = "front", className }: { card: Card; lang: string; size?: "small" | "normal" | "large"; face?: "front" | "back"; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = imageUrl(card, size, lang, face);
  const shape = cn("block aspect-[63/88] w-full rounded-[4.75%/3.4%] bg-muted", className);
  if (!url || failed === url) return <span className={cn(shape, "grid place-content-center gap-2 p-4 text-center text-sm text-muted-foreground")}><strong className="font-medium text-foreground">{displayName(card, lang)}</strong>Imagen no disponible</span>;
  return <img src={url} alt="" loading="lazy" decoding="async" className={cn(shape, "object-cover")} onError={() => setFailed(url)} />;
}

const AddButton = ({ card, name }: { card: Card; name: string }) => {
  const { quickAdd } = useStore();
  return <Button variant="secondary" size="icon" className="hover:bg-primary hover:text-primary-foreground" aria-label={`Añadir una copia de ${name}`} onClick={() => void quickAdd(card)}><Plus size={20} strokeWidth={1.75} /></Button>;
};

interface ItemProps { card: Card; copies: number; price: number | null; onOpen: (c: Card) => void; showSet?: boolean; lit?: boolean }

const Tile = memo(function Tile({ card, copies, price, onOpen, showSet, lit }: ItemProps) {
  const { prefs } = useStore();
  const name = displayName(card, prefs.language);
  return (
    <article className="card [contain-intrinsic-size:auto_320px] [content-visibility:auto]">
      <button type="button" className="card-face group relative block w-full rounded-[4.75%/3.4%] outline-offset-[-2px]" onClick={() => onOpen(card)} aria-label={copies ? `${name}, tienes ${copies}` : `${name}, no la tienes`}>
        <CardImage card={card} lang={prefs.language} className={cn("transition-opacity", !copies && !lit && "opacity-45 group-hover:opacity-80")} />
        {copies > 0 && <span className="copies absolute right-2 bottom-2 rounded-md bg-primary px-2 text-sm leading-6 font-semibold text-primary-foreground">×{num(copies)}</span>}
      </button>
      <div className="flex min-h-12 items-center justify-between gap-2 pt-1">
        <span className="min-w-0">
          <span className="block font-medium">{eur(price)}</span>
          {showSet && <span className="block truncate text-xs text-muted-foreground">{card.set_code.toUpperCase()} {card.collector_number}</span>}
        </span>
        <AddButton card={card} name={name} />
      </div>
    </article>
  );
});

const Row = memo(function Row({ card, copies, price, onOpen, showSet }: ItemProps) {
  const { prefs, setMap } = useStore();
  const name = displayName(card, prefs.language);
  return (
    <li className="flex items-center gap-2 border-b py-2 last:border-0">
      <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md text-left transition-colors hover:bg-muted/60 active:bg-muted" onClick={() => onOpen(card)}>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate", copies ? "font-medium" : "text-muted-foreground")}>{name}</span>
          <span className="block truncate text-xs text-muted-foreground"><Rarity rarity={card.rarity} />, {showSet ? `${setMap.get(card.set_code)?.name ?? card.set_code} ${card.collector_number}` : `número ${card.collector_number}`}</span>
        </span>
        {copies > 0 && <span className="shrink-0 rounded-md bg-primary px-2 text-sm leading-6 font-semibold text-primary-foreground">×{num(copies)}</span>}
        <span className="w-18 shrink-0 text-right text-sm">{eur(price)}</span>
      </button>
      <AddButton card={card} name={name} />
    </li>
  );
});

export function CardList({ cards, copies, onOpen, showSet, priceOf, lit }: {
  cards: Card[]; copies: (id: string) => number; onOpen: (c: Card) => void; showSet?: boolean; priceOf?: (c: Card) => number | null; lit?: boolean;
}) {
  const { prefs } = useStore();
  const [limit, setLimit] = useState(180);
  const grid = prefs.view === "grid";
  const Item = grid ? Tile : Row;
  const list = cards.slice(0, limit).map((c) => <Item key={c.id} card={c} copies={copies(c.id)} price={priceOf ? priceOf(c) : c.eur ?? c.eur_min} onOpen={onOpen} showSet={showSet} lit={lit} />);
  return (
    <>
      {grid ? <div className={CARD_GRID}>{list}</div> : <ul>{list}</ul>}
      {cards.length > limit && <Button variant="outline" className="mx-auto mt-6 flex" onClick={() => setLimit(limit + 300)}>Mostrar más ({num(cards.length - limit)} restantes)</Button>}
    </>
  );
}
