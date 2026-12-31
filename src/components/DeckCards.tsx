import { memo } from "react";
import { shortName, type DeckRow } from "../lib/decks";
import { eur, num, rarityColor } from "../lib/cards";
import { useStore } from "../lib/store";
import { cn } from "../lib/cn";
import { CardImage, followPointer } from "./CardList";
import { ManaCost } from "./Mana";

interface RowProps { row: DeckRow; have: number; warning?: string; lang: string; onOpen: (r: DeckRow) => void }
const stateText = (row: DeckRow, have: number) => { const n = row.quantity - have; return n <= 0 ? (row.quantity === 1 ? "La tienes" : "Las tienes") : n === 1 ? "Falta 1" : `Faltan ${n}`; };
const State = ({ row, have, warning }: { row: DeckRow; have: number; warning?: string }) => (
  <span className={cn("text-xs", warning || have < row.quantity ? "font-medium text-(--down)" : "text-muted-foreground")}>{warning ?? stateText(row, have)}</span>
);

const Tile = memo(function Tile({ row, have, warning, lang, onOpen }: RowProps) {
  const name = shortName(row.card, lang);
  return (
    <article className="deck-card -m-2 p-2 [contain-intrinsic-size:auto_220px] [content-visibility:auto]">
      <button type="button" className="foil glow group block w-full rounded-[4.75%/3.4%]" data-owned={have > 0} style={{ "--glow": rarityColor(row.card.rarity) } as React.CSSProperties} onPointerMove={followPointer} onClick={() => onOpen(row)}
        aria-label={`${row.quantity} ${name}, ${(warning ?? stateText(row, have)).toLowerCase()}`}>
        <CardImage card={row.card} lang={lang} className={cn("transition-opacity", have === 0 && "opacity-40 group-hover:opacity-90")} />
      </button>
      <span className="mt-2 flex items-baseline justify-between gap-1"><b className="text-sm font-semibold">{row.quantity}×</b><State row={row} have={have} warning={warning} /></span>
    </article>
  );
});

const Line = memo(function Line({ row, have, warning, lang, onOpen, elsewhere, edition }: RowProps & { elsewhere: string; edition: string }) {
  const price = row.card.eur ?? row.card.eur_min;
  return (
    <li className="deck-card border-b last:border-0">
      <button type="button" className="flex min-h-14 w-full items-center gap-3 rounded-md py-2 text-left transition-colors hover:bg-muted/60 active:bg-muted" onClick={() => onOpen(row)}>
        <b className="w-7 shrink-0 text-right font-semibold">{row.quantity}</b>
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{shortName(row.card, lang)}</span>
          <span className="block truncate text-xs text-muted-foreground"><State row={row} have={have} warning={warning} />{warning && have < row.quantity && `, ${stateText(row, have).toLowerCase()}`}{have < row.quantity && elsewhere}{row.pinned && `, ${edition}`}</span></span>
        <ManaCost cost={row.card.mana_cost?.split(" // ")[0]} />
        <span className="w-16 shrink-0 text-right text-sm">{eur(price === null ? null : price * row.quantity)}</span>
      </button>
    </li>
  );
});

/** Las cartas de un mazo por tipos, en imágenes o en lista según lo elegido. */
export function DeckCards({ groups, have, count, bad, elsewhere, onOpen }: {
  groups: { name: string; rows: DeckRow[] }[]; have: (r: DeckRow) => number; count: (r: DeckRow) => number; bad?: Map<string, string>; /** Dónde están ocupadas las que se tienen. */ elsewhere?: (r: DeckRow) => string; onOpen: (r: DeckRow) => void;
}) {
  const { prefs, setMap } = useStore();
  return <>{groups.map((g) => (
    <section key={g.name} className="flex flex-col gap-2">
      <h2 className="section">{g.name}<span className="font-sans text-sm font-normal tracking-normal text-muted-foreground">{num(g.rows.reduce((n, r) => n + count(r), 0))}</span></h2>
      {prefs.deckView === "visual"
        ? <div className="grid grid-cols-3 gap-x-3 gap-y-4 pt-1 sm:grid-cols-4 lg:grid-cols-5 lg:gap-x-5">{g.rows.map((r) => <Tile key={r.id} row={r} have={have(r)} warning={bad?.get(r.id)} lang={prefs.language} onOpen={onOpen} />)}</div>
        : <ul>{g.rows.map((r) => <Line key={r.id} row={r} have={have(r)} warning={bad?.get(r.id)} lang={prefs.language} onOpen={onOpen} elsewhere={elsewhere?.(r) ?? ""} edition={`${setMap.get(r.card.set_code)?.name ?? r.card.set_code} ${r.card.collector_number}`} />)}</ul>}
    </section>
  ))}</>;
}
