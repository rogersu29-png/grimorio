import { memo, useState } from "react";
import type { Card } from "../lib/api";
import { useStore } from "../lib/store";
import { defaults, displayName, eur, imageUrl } from "../lib/cards";
import { RARITY_LABEL_MAP } from "../lib/mtg";
import { IconMinus, IconPlus } from "./ui";

export function CardImage({ card, lang, size = "normal", face = "front" }: { card: Card; lang: string; size?: "small" | "normal" | "large"; face?: "front" | "back" }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = imageUrl(card, size, lang, face);
  if (!url || failed === url) return <span className="no-image"><strong>{displayName(card, lang)}</strong>Imagen no disponible</span>;
  return <img src={url} alt={displayName(card, lang)} loading="lazy" decoding="async" onError={() => setFailed(url)} />;
}

export function Stepper({ card, copies }: { card: Card; copies: number }) {
  const { byCard, change, prefs, notify } = useStore();
  const d = defaults(card, prefs.language);
  const minus = () => {
    const mine = byCard.get(card.id) ?? [];
    const exact = mine.find((i) => i.finish === d.finish && i.language === d.language && i.condition === "NM");
    const target = exact ?? (mine.length === 1 ? mine[0] : null);
    if (target) void change(card, -1, target.finish, target.language, target.condition);
    else notify("Tienes varias versiones de esta carta: ábrela para elegir cuál quitar.", "bronze");
  };
  const name = displayName(card, prefs.language);
  return (
    <span className={`stepper ${copies ? "has" : ""}`}>
      {copies > 0 && <>
        <button type="button" aria-label={`Quitar una copia de ${name}`} onClick={minus}><IconMinus size={17} /></button>
        <b aria-label={`${copies} copias`}>{copies}</b>
      </>}
      <button type="button" className="plus" aria-label={`Añadir una copia de ${name}`} onClick={() => void change(card, 1, d.finish, d.language)}><IconPlus size={17} /></button>
    </span>
  );
}

export const Rarity = ({ rarity }: { rarity: string }) => <span className={`rarity ${rarity}`}>{RARITY_LABEL_MAP[rarity] ?? rarity}</span>;

interface TileProps { card: Card; copies: number; onOpen: (c: Card) => void; showSet?: boolean; price?: number | null; lit?: boolean }

export const CardTile = memo(function CardTile({ card, copies, onOpen, showSet, price, lit }: TileProps) {
  const { prefs } = useStore();
  return (
    <article className={`card ${copies > 0 || lit ? "" : "missing"} ${copies > 1 ? "repeated" : ""}`}>
      <button type="button" className="card-face" onClick={() => onOpen(card)} aria-label={`Ver ${displayName(card, prefs.language)}`}>
        <CardImage card={card} lang={prefs.language} />
      </button>
      <div className="card-line">
        <span className="card-info">
          <strong>{eur(price === undefined ? card.eur ?? card.eur_min : price)}</strong>
          <span className={`rarity ${card.rarity}`} title={RARITY_LABEL_MAP[card.rarity]}>{showSet ? card.set_code.toUpperCase() : ""} {card.collector_number}</span>
        </span>
        <Stepper card={card} copies={copies} />
      </div>
    </article>
  );
});

export const CardRow = memo(function CardRow({ card, copies, onOpen, showSet, price }: TileProps) {
  const { prefs, setMap } = useStore();
  return (
    <li className={copies > 0 ? "" : "missing"}>
      <button type="button" className="row-open" onClick={() => onOpen(card)}>
        <span className="row-num">{card.collector_number}</span>
        <span className="row-text"><strong>{displayName(card, prefs.language)}</strong><span>{showSet ? setMap.get(card.set_code)?.name ?? card.set_code : <Rarity rarity={card.rarity} />}</span></span>
        <span className="row-price">{eur(price === undefined ? card.eur ?? card.eur_min : price)}</span>
      </button>
      <Stepper card={card} copies={copies} />
    </li>
  );
});

export function CardList({ cards, copiesOf, onOpen, showSet, priceOf, lit }: {
  cards: Card[]; copiesOf: (id: string) => number; onOpen: (c: Card) => void; showSet?: boolean; priceOf?: (c: Card) => number | null; lit?: boolean;
}) {
  const { prefs } = useStore();
  const [limit, setLimit] = useState(180);
  const Item = prefs.view === "grid" ? CardTile : CardRow;
  const list = cards.slice(0, limit).map((c) => <Item key={c.id} card={c} copies={copiesOf(c.id)} onOpen={onOpen} showSet={showSet} price={priceOf?.(c)} lit={lit} />);
  return (
    <>
      {prefs.view === "grid" ? <div className="cards">{list}</div> : <ul className="rows">{list}</ul>}
      {cards.length > limit && <button type="button" className="btn more" onClick={() => setLimit(limit + 300)}>Mostrar más ({cards.length - limit} restantes)</button>}
    </>
  );
}
