import { memo, useState } from "react";
import type { Card } from "../lib/api";
import { useStore } from "../lib/store";
import { defaults, displayName, eur, imageUrl } from "../lib/cards";
import { RARITY_LABEL_MAP } from "../lib/mtg";
import { Badge, IconMinus, IconPlus } from "./ui";

export function CardImage({ card, lang, size = "normal", face = "front" }: { card: Card; lang: string; size?: "small" | "normal" | "large"; face?: "front" | "back" }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = imageUrl(card, size, lang, face);
  if (!url || failed === url) return <span className="gallery-card-fallback"><strong>{displayName(card, lang)}</strong><span>Sin imagen</span></span>;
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
  return (
    <span className="stepper">
      <button type="button" aria-label={`Quitar una copia de ${card.name}`} disabled={copies === 0} onClick={minus}><IconMinus size={15} /></button>
      <span className="mono" aria-label={`${copies} copias`}>{copies}</span>
      <button type="button" aria-label={`Añadir una copia de ${card.name}`} onClick={() => void change(card, 1, d.finish, d.language)}><IconPlus size={15} /></button>
    </span>
  );
}

const TONE: Record<string, "mythic" | "rare" | "uncommon" | "common"> = { mythic: "mythic", rare: "rare", uncommon: "uncommon", common: "common" };
export const RarityBadge = ({ rarity }: { rarity: string }) => <Badge tone={TONE[rarity] ?? "default"}>{RARITY_LABEL_MAP[rarity] ?? rarity}</Badge>;

interface TileProps { card: Card; copies: number; onOpen: (c: Card) => void; showSet?: boolean; price?: number | null }

export const CardTile = memo(function CardTile({ card, copies, onOpen, showSet, price }: TileProps) {
  const { prefs } = useStore();
  return (
    <article className={`gallery-card tile ${copies > 0 ? "owned" : "missing"}`}>
      <button type="button" className="tile-open" onClick={() => onOpen(card)} aria-label={`Ver ${displayName(card, prefs.language)}`}>
        <span className="gallery-card-media"><CardImage card={card} lang={prefs.language} /></span>
        <span className="gallery-card-name">{displayName(card, prefs.language)}</span>
        <span className="gallery-card-meta">
          <span>{showSet ? `${card.set_code.toUpperCase()} ` : ""}#{card.collector_number}</span>
          <strong className="mono">{eur(price === undefined ? card.eur ?? card.eur_min : price)}</strong>
        </span>
      </button>
      <Stepper card={card} copies={copies} />
    </article>
  );
});

export const CardRow = memo(function CardRow({ card, copies, onOpen, showSet, price }: TileProps) {
  const { prefs } = useStore();
  return (
    <li className={`card-row ${copies > 0 ? "row-owned" : ""}`}>
      <button type="button" className="card-row-open" onClick={() => onOpen(card)}>
        <span className="mono card-row-num">{showSet ? card.set_code.toUpperCase() : card.collector_number}</span>
        <span className="ledger-text">
          <strong>{displayName(card, prefs.language)}</strong>
          <small>{showSet ? `#${card.collector_number} · ` : ""}{RARITY_LABEL_MAP[card.rarity] ?? card.rarity}</small>
        </span>
        <span className="mono card-row-price">{eur(price === undefined ? card.eur ?? card.eur_min : price)}</span>
      </button>
      <Stepper card={card} copies={copies} />
    </li>
  );
});

export function CardList({ cards, copiesOf, onOpen, showSet, priceOf }: {
  cards: Card[]; copiesOf: (id: string) => number; onOpen: (c: Card) => void; showSet?: boolean; priceOf?: (c: Card) => number | null;
}) {
  const { prefs } = useStore();
  const [limit, setLimit] = useState(180);
  const shown = cards.slice(0, limit);
  const Item = prefs.view === "grid" ? CardTile : CardRow;
  const list = shown.map((c) => <Item key={c.id} card={c} copies={copiesOf(c.id)} onOpen={onOpen} showSet={showSet} price={priceOf?.(c)} />);
  return (
    <>
      {prefs.view === "grid" ? <div className="card-gallery">{list}</div> : <ul className="card-rows">{list}</ul>}
      {cards.length > limit && (
        <button type="button" className="btn more" onClick={() => setLimit(limit + 300)}>Mostrar más ({cards.length - limit} restantes)</button>
      )}
    </>
  );
}
